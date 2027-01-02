import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

// 실제 DB, 개발 서버와 시뮬레이터 대신 각 명령이 하위 프로세스를 하나 더 실행하게 한다.
for (const fail of [false, true]) {
  test(fail ? '웹 명령 실패 시 나머지를 종료하고 종료 코드를 전달한다' : 'SIGINT로 세 명령과 하위 프로세스를 함께 종료한다', { timeout: 12000 }, async t => {
    const dir = mkdtempSync(join(tmpdir(), 'closet-local-'))
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    writeFileSync(join(dir, 'pnpm'), `#!/bin/sh
node -e 'console.log(process.argv[1], process.pid); setTimeout(() => {}, 9000)' "$1" &
wait "$!" || exit 17
`, { mode: 0o755 })
    const child = spawn(process.execPath, [fileURLToPath(new URL('./local.mjs', import.meta.url))], {
      env: { ...process.env, PATH: dir + ':' + process.env.PATH },
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    t.after(() => child.kill())
    const done = once(child, 'exit')
    const pids = new Map()
    for await (const line of createInterface({ input: child.stdout })) {
      const match = line.match(/^\[(\w+)\] (\S+) (\d+)$/)
      if (!match) continue
      pids.set(match[1] + ' ' + match[2], Number(match[3]))
      if (pids.size === 3) {
        if (fail) process.kill(pids.get('WEB web:dev'), 'SIGTERM')
        else child.kill('SIGINT')
      }
    }
    assert.deepEqual([...pids.keys()].sort(), ['API api:local', 'IOS native:ios:local', 'WEB web:dev'])
    assert.equal((await done)[0], fail ? 17 : 130)
    for (const pid of pids.values()) assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' })
  })
}
