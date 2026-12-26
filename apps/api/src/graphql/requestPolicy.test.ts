import assert from 'node:assert/strict'
import test from 'node:test'
import { getOperationAST, parse } from 'graphql'
import { buildApp } from '../app.js'
import { toGraphQLError } from './errors.js'
import { memoryLimits, reserveLimit } from '../lib/requestLimits.js'
import { operationCost } from './requestPolicy.js'

test('분당 제한은 키별로 적용하고 만료 후 용량을 회수한다', async t => {
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const take = memoryLimits(2)
  assert.ok(await take('viewer', 'a', 299))
  assert.equal(await take('viewer', 'a', 2), null)
  assert.ok(await take('viewer', 'a', 1))
  now++
  assert.ok(await take('viewer', 'b', 300))
  assert.equal(await take('viewer', 'c', 1), null)
  now += 59_999
  assert.ok(await take('viewer', 'c', 300))
  assert.equal(await take('viewer', 'b', 1), null)
})

function cost(query: string) {
  const doc = parse(query)
  return operationCost(doc, getOperationAST(doc)!.selectionSet)
}

test('조회 비용은 조각과 별칭을 반영하고 한도를 넘는 문서는 거절한다', () => {
  assert.deepEqual(cost('query { ...Summary } fragment Summary on Query { a: me { id } b: me { id } }'),
    { roots: 2, login: 0, costly: 0 })
  assert.equal(cost('mutation { a: testLogin { viewer { id } } }').login, 1)
  assert.equal(cost('query { ... on Query { a: todayOutfitRecommendation { date } } }').costly, 1)
  assert.throws(() => cost('{ ' + 'item { '.repeat(12) + 'id' + ' }'.repeat(13)), /너무 많아요/)
  assert.throws(() => cost('{ ' + 'item '.repeat(13) + '}'), /너무 많아요/)
  assert.throws(() => cost('{ list { ' + 'id '.repeat(500) + '}}'), /너무 많아요/)
})

test('일반 오류는 내부 원인 대신 공개용 메시지와 코드만 반환한다', () => {
  const result = toGraphQLError(new Error('internal detail'), '처리 실패', 'REQUEST_FAILED')
  assert.equal(result.message, '처리 실패')
  assert.deepEqual(result.extensions, { code: 'REQUEST_FAILED' })
})

test('GraphQL 응답은 캐시하지 않고 문서 한도와 허용 출처를 적용한다', async t => {
  const app = await buildApp()
  t.after(() => app.close())
  const request = (query: string, origin = 'https://closet.native') =>
    app.inject({ method: 'POST', url: '/graphql', headers: { origin }, payload: { query } })
  const result = await request('{ __typename }')
  assert.equal(result.statusCode, 200)
  assert.equal(result.headers['cache-control'], 'no-store')
  assert.equal(result.headers['x-content-type-options'], 'nosniff')
  assert.equal(result.headers['access-control-allow-origin'], 'https://closet.native')
  const other = await request('{ __typename }', 'https://other.invalid')
  assert.equal(other.headers['access-control-allow-origin'], undefined)
  const tooLarge = await request(' '.repeat(65_537))
  assert.equal(tooLarge.statusCode, 413)
  const overLimit = await request('{ ' + '__typename '.repeat(13) + '}')
  assert.equal(overLimit.statusCode, 400)
  assert.equal(overLimit.json().errors[0].extensions.code, 'QUERY_LIMIT_EXCEEDED')
  assert.equal(overLimit.json().errors[0].extensions.stacktrace, undefined)
})

test('요청 한도는 설정된 프록시 수만큼만 전달 주소를 신뢰한다', async t => {
  const original = process.env
  process.env = { ...original }
  t.after(() => { process.env = original })
  delete process.env.TRUST_PROXY_HOPS
  // 직접 연결은 소켓 주소를 사용한다. 프록시 한 대 뒤에서는 그 프록시가 추가한 주소로 집계한다.
  const proxy = '192.0.2.1'
  const client = '198.51.100.1'
  const request = (app: Awaited<ReturnType<typeof buildApp>>) => app.inject({
    method: 'POST', url: '/graphql', remoteAddress: proxy,
    headers: { 'x-forwarded-for': '203.0.113.1, ' + client },
    payload: { query: '{ __typename }' },
  })
  const direct = await buildApp()
  t.after(() => direct.close())
  assert.ok(await reserveLimit('ip', proxy, 1200))
  assert.equal((await request(direct)).statusCode, 429)

  process.env.TRUST_PROXY_HOPS = '1'
  const proxied = await buildApp()
  t.after(() => proxied.close())
  assert.equal((await request(proxied)).statusCode, 200)
  assert.ok(await reserveLimit('ip', client, 1199))
  assert.equal((await request(proxied)).statusCode, 429)

  for (const invalid of ['-1', '0.5', '11', 'true']) {
    process.env.TRUST_PROXY_HOPS = invalid
    await assert.rejects(buildApp(), /TRUST_PROXY_HOPS/)
  }
})
