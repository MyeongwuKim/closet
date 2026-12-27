// 기존 검사를 조합하고 실행마다 별도 폴더에 명령·종료 상태·Playwright 증거를 남긴다.
import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { stripVTControlCharacters } from 'node:util'

const [mode, ...args] = process.argv.slice(2)
const root = 'qa-results'
if (mode === 'report') {
  const reports = existsSync(root) ? readdirSync(root).map(id => root + '/' + id) : []
  const modified = dir => statSync(dir + '/index.html').mtimeMs
  const report = [...reports, 'playwright-report'].filter(dir => existsSync(dir + '/index.html'))
    .sort((a, b) => modified(b) - modified(a))[0]
  if (!report) throw new Error('보고서가 없습니다. pnpm qa:quick 또는 pnpm qa:all을 먼저 실행하세요.')
  console.log(resolve(report))
  const result = spawnSync('pnpm', ['exec', 'playwright', 'show-report', report, '--host', '127.0.0.1', ...args], { stdio: 'inherit' })
  process.exit(result.status ?? 1)
}

const steps = []
const add = (id, name, command, ...extra) => steps.push({ id, name, argv: [...command.split(' '), ...extra] })
const browser = (...filters) => add('browser', '브라우저 · 모의 GraphQL', 'pnpm test:e2e', '--workers=4', ...filters)
const api = () => add('api', 'API 단위', 'pnpm test:unit:api')
const web = () => add('web', '웹 단위·컴포넌트', 'pnpm test:unit:web')
const native = () => add('native', '네이티브 로직·브리지', 'pnpm test:unit:native')
const scripts = () => add('scripts', '배포 게이트·릴리스 도구', 'node --test', 'scripts/*.test.mjs')
const generate = () => add('prisma', 'Prisma 클라이언트', 'pnpm --filter @closet/api db:generate')
const mongo = () => add('mongo', '격리 MongoDB 통합', 'pnpm test:integration:api', ...(args.includes('--docker') ? ['--docker'] : []))
const bundle = () => {
  add('bundle', '네이티브 웹 번들 생성', 'pnpm build:web-bundle')
  add('native-types', '네이티브 타입', 'pnpm --filter @closet/native exec tsc --noEmit')
  add('offline', '오프라인 웹 번들', 'pnpm test:e2e:web-bundle', '--reporter=list,html', '--trace=retain-on-failure')
}

// 명시한 기능 또는 Git 변경을 사용한다. 공통 코드·알 수 없는 변경은 좁게 추측하지 않는다.
function quick() {
  const git = (...params) => execFileSync('git', params, { encoding: 'utf8' }).split('\0').filter(Boolean)
  const targets = args.filter(value => value !== '--docker')
  const files = targets.length ? targets : [
    ...git('diff', '--name-only', '-z', process.env.QA_BASE || 'HEAD'),
    ...git('ls-files', '-z', '--others', '--exclude-standard'),
  ]
  const groups = new Set()
  const specs = new Set()
  const patterns = {
    auth: /^(account|web-session|security-text)/,
    plan: /^(plan|temperature-|recent-wear|recommendation-|thermal-recommendation)/,
    closet: /^(closet|catalog|registration|wardrobe|editorial-layout)/,
    lookbook: /^(lookbook|outfit|preview|style-recommendation|studio-|recommendation|single-dress|editorial-layout)/,
    profile: /^(account|settings|statistics|style-recommendation)/,
    recommend: /^(recommendation|thermal-recommendation|style-recommendation|planner-tomorrow)/,
    settings: /^(settings|account|app-info|notification|test-credit)/,
    'wear-history': /^(temperature-|statistics|recent-wear|lookbook-wear|planner-wear)/,
    weather: /^(notification-weather|lookbook-wear|thermal-recommendation|planner-tomorrow)/,
  }
  for (const path of files) {
    if (/^tests\/[^/]+\.spec\.ts(:\d+)?$/.test(path)) {
      if (!existsSync(path.split(':')[0])) throw new Error('테스트 파일이 없습니다. ' + path)
      specs.add(path)
      continue
    }
    if (path.startsWith('tests/ai-api/')) throw new Error('유료 AI 검사는 QA 대상이 아닙니다.')
    if (path.endsWith('.md') || path === '.gitignore') continue
    if (path === 'scripts/qa-mongo.mjs' || path.endsWith('.integration.test.ts')) {
      groups.add('mongo')
      continue
    }
    if (path.startsWith('apps/api/')) groups.add('api')
    else if (path.startsWith('apps/native/')) groups.add('native')
    else if (path.startsWith('tests/web-bundle/')) groups.add('bundle')
    else if (path.startsWith('scripts/') || path.startsWith('.github/')) groups.add('scripts')
    else if (path.startsWith('apps/web/tests/')) groups.add('web')
    else if (['api', 'web', 'native', 'scripts', 'bundle'].includes(path)) groups.add(path)
    else {
      const feature = path.match(/^apps\/web\/src\/features\/([^/]+)/)?.[1] ?? path
      if (Object.hasOwn(patterns, feature)) {
        groups.add('web')
        for (const spec of readdirSync('tests')) {
          if (spec.endsWith('.spec.ts') && patterns[feature].test(spec)) specs.add('tests/' + spec)
        }
      } else if (!targets.length || path.startsWith('apps/') || path.startsWith('packages/')) {
        // 공통 변경은 단위 검사와 주요 화면의 대표 흐름으로 빠르게 확인한다.
        for (const group of ['api', 'web', 'native', 'scripts']) groups.add(group)
        for (const spec of ['plan-swipe', 'closet', 'lookbook']) specs.add('tests/' + spec + '.spec.ts')
      } else throw new Error('지원하는 범위: ' + Object.keys(patterns).join(', ') + ', api, web, native, scripts, bundle, tests/*.spec.ts')
    }
  }
  if (groups.has('api') || groups.has('mongo')) generate()
  if (groups.has('api')) api()
  if (groups.has('mongo')) mongo()
  if (groups.has('web')) web()
  if (groups.has('native')) native()
  if (groups.has('scripts')) scripts()
  if (groups.has('bundle')) bundle()
  if (specs.size) browser(...specs)
  if (!steps.length) throw new Error('검사할 코드 변경이 없습니다. 예: pnpm qa:quick plan')
}

if (mode === 'quick') quick()
else if (['all', 'checks'].includes(mode) && args.every(arg => arg === '--docker')) {
  generate()
  add('shared-types', '공용 타입', 'pnpm --filter @closet/types typecheck')
  add('api-types', 'API 타입', 'pnpm --filter @closet/api typecheck')
  add('web-types', '웹 타입', 'pnpm --filter @closet/web exec tsc -b --noEmit')
  add('e2e-types', 'E2E 타입', 'pnpm typecheck:e2e')
  add('lint', '웹 ESLint', 'pnpm lint')
  scripts()
  add('policy', '앱 업데이트 정책 검증', 'pnpm validate:native-update-policy')
  api()
  web()
  native()
  mongo()
  add('build', '워크스페이스 빌드', 'pnpm build')
  bundle()
  if (mode === 'all') browser()
} else throw new Error('qa:all [--docker] 또는 qa:quick [기능명 | 테스트 경로]')

const dir = resolve(root, Date.now() + '-' + mode)
mkdirSync(dir, { recursive: true })
// Node의 TAP·spec 형식과 Playwright 요약에서 개수를 읽되 실제 종료 코드를 우선한다.
function counts(output) {
  const result = { passed: 0, failed: 0, omitted: 0 }
  for (const line of output.split('\n')) {
    const node = line.match(/^(?:ℹ|#) (pass|fail|skipped|cancelled|todo) (\d+)$/)
    const pw = line.match(/^\s*(\d+) (passed|failed|skipped|interrupted|did not run)\b/)
    if (!node && !pw) continue
    const key = node ? node[1] : pw[2]
    const field = key.startsWith('pass') ? 'passed' : key.startsWith('fail') ? 'failed' : 'omitted'
    result[field] += Number(node ? node[2] : pw[1])
  }
  return result
}

const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

// 각 단계의 실패를 보존하면서 독립 검사를 계속한다. 중단된 실행은 미실행 상태를 남긴다.
function report() {
  const rows = steps.map(({ id, name, argv, status, totals, failures }) => {
    const html = existsSync(dir + '/' + id + '/index.html')
    const detail = totals ? `<small>통과 ${totals.passed} · 실패 ${totals.failed} · 미완료 ${totals.omitted}</small>` : ''
    const evidence = html ? `<a href="./${id}/index.html">테스트별 결과와 증거</a>` : ''
    const errors = failures?.length ? `<ul>${failures.map(line => `<li>${escape(line)}</li>`).join('')}</ul>` : ''
    return `<tr><td><strong>${name}</strong>${detail}${errors}
      <details><summary>실행 명령</summary><code>${escape(argv.join(' '))}</code></details></td>
      <td><b data-state="${status}">${status ?? '미실행'}</b></td>
      <td>${evidence}${status ? `<a href="./${id}.log">실행 로그</a>` : ''}</td></tr>`
  }).join('')
  const passed = steps.filter(s => s.status === '통과').length
  const failed = steps.filter(s => s.status === '실패').length
  const time = new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })
  writeFileSync(dir + '/index.html', `<!doctype html><html lang="ko"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1"><title>Closet QA</title>
    <style>
      body{font:16px/1.55 system-ui;color:#212930;max-width:1024px;margin:4% auto;padding:0 18px;word-break:keep-all}
      h1{font-size:26px;margin:0}small,summary{color:#546273;font-size:14px}small,a{display:block}summary{cursor:pointer;width:fit-content}
      table{border-collapse:collapse;width:100%;table-layout:fixed}th,td{padding:14px;text-align:left;border-bottom:1px solid #dce3eb}
      th{background:#f2f5f8}th:nth-child(2){width:88px}th:last-child{width:180px}
      td{overflow-wrap:anywhere}b{white-space:nowrap;padding:4px 10px;border-radius:6px;background:#f1f3f6}
      a{color:#195598;padding:3px 0}ul{padding-left:18px}li{font-size:14px;color:#982c28}
      [data-state="실패"]{color:#a52924;background:#ffede9}[data-state="통과"]{color:#106040;background:#e2f5eb}
      @media(max-width:600px){thead{display:none}tr{display:grid;grid-template-columns:1fr auto;border-top:1px solid #ced8e3}td{border:0;padding:10px 0}td:last-child{grid-column:1/-1;display:flex;gap:16px}}
    </style>
    <h1>Closet QA · ${mode}</h1><small>${time} KST</small>
    <p>전체 ${steps.length}단계 중 통과 ${passed} · 실패 ${failed} · 미완료 ${steps.length - passed - failed}</p>
    <table><thead><tr><th>검사</th><th>결과</th><th>상세</th></tr></thead><tbody>${rows}</tbody></table>
    <p>실행 로그에서 테스트 이름과 기대값·실제값을 확인하세요. 브라우저 실패 시 상세 결과에서 스크린샷과 Trace를 열 수 있습니다.</p></html>`)
  writeFileSync(dir + '/results.json', JSON.stringify(steps, null, 2))
}

console.log(dir)
report()
for (const step of steps) {
  const { id, name, argv } = step
  if (['native-types', 'offline'].includes(id) && steps.find(s => s.id === 'bundle').status !== '통과') {
    console.error('번들 생성 실패로 미실행', name)
    continue
  }
  const log = dir + '/' + id + '.log'
  const fd = openSync(log, 'w')
  const env = { ...process.env, NO_COLOR: '1', DATABASE_URL: 'mongodb://127.0.0.1:1/qa_unavailable', TEST_DATABASE_URL: '', OPENAI_API_KEY: '',
    PLAYWRIGHT_HTML_OPEN: 'never', PLAYWRIGHT_HTML_OUTPUT_DIR: dir + '/' + id }
  delete env.FORCE_COLOR
  if (['browser', 'offline'].includes(id)) argv.push('--output=' + dir + '/' + id + '-results')
  console.log('▶', name, argv.join(' '))
  const result = spawnSync(argv[0], argv.slice(1), { env, stdio: ['ignore', fd, fd] })
  closeSync(fd)
  const output = stripVTControlCharacters(readFileSync(log, 'utf8'))
  if (['api', 'web', 'native', 'scripts', 'mongo', 'browser', 'offline'].includes(id)) step.totals = counts(output)
  const incomplete = step.totals && (step.totals.omitted || step.totals.failed || !step.totals.passed)
  step.status = result.status === 0 && !incomplete ? '통과' : '실패'
  if (step.status === '실패') {
    step.failures = output.split('\n').filter(line => /^\s*(✘|✖|not ok )/.test(line)).slice(0, 10)
  }
  step.exitCode = result.status
  report()
  console.log(step.status, log)
  if (step.status === '실패') {
    process.exitCode = 1
    if (result.error) console.error(result.error.message)
    if (incomplete) console.error('실패 또는 미완료 검사나 누락된 결과가 있습니다.', step.totals)
    console.error(output.split('\n').slice(-25).join('\n'))
  }
  if (result.signal) break
}
if (process.env.GITHUB_STEP_SUMMARY) {
  const table = steps.map(({ name, id, status, totals }) => {
    const counts = totals ? `${totals.passed} / ${totals.failed} / ${totals.omitted}` : '—'
    return `| ${name} | ${status ?? '미실행'} | ${counts} | ${id}.log |`
  })
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, ['## Closet QA', '| 검사 | 결과 | 통과 / 실패 / 미완료 | 증거 |', '|---|---|---|---|', ...table, ''].join('\n'))
}
console.log('보고서 열기  pnpm qa:report')
