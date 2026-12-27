// QA 전용 단일 노드 복제 세트를 띄우고, 각 통합 파일에 고유한 빈 DB와 실행 플래그를 전달한다.
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { createConnection, createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'

// TEST_DATABASE_URL만 읽는 파일과 별도 플래그가 필요한 파일 모두 DB 이름 검사를 그대로 통과해야 한다.
const suites = new Map([
  ['features/image/archived-wardrobe-image-cleanup', ['image_orphan']],
  ['features/image/image-orphan-cleanup', ['image_orphan']],
  ['features/outfit/outfit-duplicate', ['outfit']],
  ['features/outfit/preview-job', ['preview', 'AI_INTEGRATION_DATABASE']],
  ['features/planner/recent-wear-conflict', ['recent_wear', 'RECENT_WEAR_INTEGRATION_DATABASE']],
  ['features/planner/wear-weather', ['wear_weather', 'WEAR_WEATHER_INTEGRATION_DATABASE']],
  ['features/preview-credits/preview-credit', ['credit', 'AI_INTEGRATION_DATABASE']],
  ['features/preview-credits/test-credit-refill', ['credit_refill', 'TEST_CREDIT_REFILL_INTEGRATION_DATABASE']],
  ['features/user/account-deletion', ['account']],
  ['features/user/user-style-profile', ['style_profile', 'STYLE_PROFILE_INTEGRATION_DATABASE']],
  ['lib/ai/shared-ai-executor', ['executor', 'AI_INTEGRATION_DATABASE']],
  ['lib/requestLimits', ['limits']],
])
const suffix = '.integration.test.ts'
for (const file of readdirSync('apps/api/src', { recursive: true })) {
  if (file.endsWith(suffix) && !suites.has(file.slice(0, -suffix.length))) throw new Error(`격리 DB 설정이 필요합니다. ${file}`)
}
const apiRequire = createRequire(new URL('../apps/api/package.json', import.meta.url))
const loader = pathToFileURL(apiRequire.resolve('tsx')).href
const docker = process.argv.includes('--docker')
const name = 'closet-qa-' + randomBytes(8).toString('hex')
const server = createServer()
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const { port } = server.address()
server.close()
await once(server, 'close')
const root = mkdtempSync(join(tmpdir(), 'closet-qa-'))
const uri = `mongodb://127.0.0.1:${port}`
const args = ['--bind_ip', '127.0.0.1', '--port', String(port), '--replSet', name, '--nounixsocket']
let mongo
let stopped = false
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { stopped = true })

// 컨테이너나 프로세스가 시작돼도 mongod가 아직 연결을 받지 않을 수 있다.
async function waitForMongo() {
  const deadline = Date.now() + 30000
  while (!stopped && Date.now() < deadline) {
    if (mongo && (mongo.exitCode !== null || mongo.signalCode !== null)) throw new Error('MongoDB 시작 중 종료')
    const socket = createConnection(port, '127.0.0.1')
    try {
      await once(socket, 'connect', { signal: AbortSignal.timeout(1000) })
      return
    } catch (error) {
      if (error.code !== 'ECONNREFUSED' && error.name !== 'AbortError') throw error
    } finally {
      socket.destroy()
    }
    await delay(200)
  }
  throw new Error(stopped ? '통합 검사 중단' : 'MongoDB 연결 대기 시간 초과 (30초)')
}

// 레플리카 이름을 검증해 포트 충돌 시 다른 MongoDB 인스턴스를 초기화하지 않는다.
function initialize() {
  const command = [
    '--quiet', '--norc', uri + '/admin?directConnection=true&serverSelectionTimeoutMS=30000',
    '--eval', `
      if (db.adminCommand({getCmdLineOpts:1}).parsed.replication.replSet !== '${name}') quit(1)
      if (!rs.initiate({_id:'${name}', members:[{_id:0, host:'127.0.0.1:${port}'}]}).ok) quit(1)
      for (let i=0; i<100; i++) {
        if (db.hello().isWritablePrimary) quit(0)
        sleep(200)
      }
      quit(1)
    `,
  ]
  const result = docker
    ? spawnSync('docker', ['exec', name, 'mongosh', ...command], { stdio: 'inherit', timeout: 60000 })
    : spawnSync('mongosh', command, { stdio: 'inherit', timeout: 60000 })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error('MongoDB 테스트 복제 세트 초기화 실패')
}

// 실행기 재시작 검사가 루트 기준 경로로 자식 프로세스를 생성하므로 루트에서 API의 tsx를 읽는다.
async function runTests() {
  let index = 0
  const failures = []
  for (const [file, [prefix, flag]] of suites) {
    // 파일 실행 사이에 OS의 중단 신호를 반영한다.
    await new Promise(resolve => setImmediate(resolve))
    if (stopped) throw new Error('통합 검사 중단')
    const url = `${uri}/closet_${prefix}_test_${++index}`
    const env = { PATH: process.env.PATH, NODE_ENV: 'test', DATABASE_URL: url, TEST_DATABASE_URL: url }
    if (flag) env[flag] = '1'
    console.log(`\nMongoDB  ${file}`)
    const result = spawnSync(process.execPath, ['--import', loader,
      '--test', '--test-reporter=tap', 'apps/api/src/' + file + suffix], { env, encoding: 'utf8', timeout: 120000 })
    process.stdout.write(result.stdout ?? '')
    process.stderr.write(result.stderr ?? '')
    if (result.error) console.error(result.error)
    if (result.status !== 0 || !/^# skipped 0$/m.test(result.stdout) || !/^# pass [1-9]/m.test(result.stdout)) failures.push(file)
  }
  if (failures.length) throw new Error('통합 검사 실패 또는 누락: ' + failures.join(', '))
}

try {
  if (docker) {
    const result = spawnSync('docker', ['run', '--rm', '--detach', '--name', name, '--network', 'host',
      'mongo:8.0', 'mongod', ...args], { stdio: 'inherit' })
    if (result.error) throw result.error
    if (result.status !== 0) throw new Error('MongoDB 컨테이너 시작 실패')
  } else {
    mongo = spawn('mongod', [...args, '--dbpath', root, '--logpath', join(root, 'mongo.log')], { stdio: 'inherit' })
    await once(mongo, 'spawn')
  }
  await waitForMongo()
  initialize()
  await runTests()
} finally {
  if (docker) {
    const cleanup = spawnSync('docker', ['rm', '-f', name], { stdio: 'inherit' })
    if (cleanup.status !== 0) process.exitCode = 1
  } else if (mongo?.pid && mongo.exitCode === null && mongo.signalCode === null) {
    mongo.kill('SIGTERM')
    await once(mongo, 'exit')
  }
  rmSync(root, { recursive: true, force: true })
}
