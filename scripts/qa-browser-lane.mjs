// 기존 Playwright 묶음 안에서 긴 시나리오가 한 실행기에 몰리지 않게 순번대로 나눈다.
import { readFileSync, writeFileSync } from 'node:fs'
import { deepStrictEqual, ok } from 'node:assert'
import { join } from 'node:path'

const [mode, number, total] = process.argv.slice(2)
const lane = Number(number)
const count = Number(total)
ok(Number.isInteger(lane) && Number.isInteger(count) && lane > 0 && lane <= count)
const file = name => join(process.env.RUNNER_TEMP, name)
function tests(name) {
  const report = JSON.parse(readFileSync(file(name), 'utf8'))
  deepStrictEqual(report.errors, [])
  const entries = []
  function visit(suite, path) {
    for (const spec of suite.specs) {
      ok(spec.id && spec.tests.length === 1, '단일 프로젝트 테스트만 지원합니다.')
      entries.push({ id: spec.id, title: [...path, spec.title].join(' › '), test: spec.tests[0] })
    }
    for (const child of suite.suites ?? []) visit(child, [...path, child.title])
  }
  for (const suite of report.suites) visit(suite, [suite.file])
  ok(entries.length && new Set(entries.map(item => item.id)).size === entries.length)
  return entries
}

const planned = tests('shard.json').filter((_, index) => index % count === lane - 1)
ok(planned.length, '실행할 브라우저 검사가 없습니다.')
if (mode === 'list') {
  writeFileSync(file('lane.txt'), planned.map(item => item.title).join('\n') + '\n')
} else if (mode === 'verify') {
  // 목록 구문 변경이나 동명 테스트로 인한 누락·중복을 통과 처리하지 않는다.
  const actual = tests('browser.json')
  const ids = items => items.map(item => item.id).sort()
  deepStrictEqual(ids(actual), ids(planned))
  for (const { title, test } of actual) {
    ok(test.status === 'expected' && test.results.at(-1)?.status === 'passed', title)
  }
  console.log('검증된 브라우저 테스트', actual.length)
} else {
  throw new Error('list 또는 verify를 지정해주세요.')
}
