import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'

// 각 pnpm 명령의 하위 프로세스까지 같은 그룹에 두고 이번 실행에서 시작한 그룹만 종료한다.
const groups = new Set()
let stopping = false

function signalGroups(signal) {
  for (const pid of groups) {
    try {
      process.kill(-pid, signal)
    } catch (error) {
      if (error.code !== 'ESRCH') throw error
      groups.delete(pid)
    }
  }
}

function stop(code) {
  if (stopping) return
  stopping = true
  process.exitCode = code
  signalGroups('SIGTERM')
  // pnpm이 먼저 종료돼도 아직 정리 중인 Metro와 watch 프로세스를 기다린다.
  const deadline = Date.now() + 3000
  const timer = setInterval(() => {
    signalGroups(0)
    if (groups.size && Date.now() < deadline) return
    clearInterval(timer)
    signalGroups('SIGKILL')
  }, 100)
}

function start(label, script) {
  // Expo는 stdout이 TTY일 때만 키보드 메뉴를 사용한다.
  const interactive = label === 'IOS' && process.stdout.isTTY && process.stdin.isTTY
  console.log(`[${label}] pnpm ${script}`)
  const child = spawn('pnpm', [script], {
    detached: true,
    stdio: interactive ? 'inherit' : ['ignore', 'pipe', 'pipe'],
  })
  if (child.pid) groups.add(child.pid)
  if (!interactive) {
    for (const [input, output] of [[child.stdout, process.stdout], [child.stderr, process.stderr]]) {
      createInterface({ input }).on('line', line => output.write(`[${label}] ${line}\n`))
    }
  }
  child.on('error', error => {
    console.error(`[${label}] ${error.message}`)
    stop(1)
  })
  child.on('exit', (code, signal) => {
    if (stopping) return
    console.log(`[${label}] 종료 (${signal ?? code}) · 다른 서버도 종료합니다.`)
    stop(code ?? (signal === 'SIGINT' ? 130 : 1))
  })
}

process.on('SIGINT', () => stop(130))
process.on('SIGTERM', () => stop(143))
process.on('SIGHUP', () => stop(129))
start('API', 'api:local')
start('WEB', 'web:dev')
start('IOS', 'native:ios:local')
