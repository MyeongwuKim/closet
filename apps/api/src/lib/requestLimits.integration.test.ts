import assert from 'node:assert/strict'
import test from 'node:test'
import { PrismaClient } from '@prisma/client'

test('독립된 두 서버가 요청 한도와 로그인 예약·환불·세대 변경을 MongoDB에서 공유한다', {
  skip: !process.env.TEST_DATABASE_URL, timeout: 30000,
}, async t => {
  const url = process.env.TEST_DATABASE_URL!
  assert.match(url, /^mongodb:\/\/127\.0\.0\.1:\d+\/closet_limits_test_\d+$/)
  process.env.DATABASE_URL = url
  const { prisma } = await import('./prisma.js')
  const { installRequestLimitStorage, mongoLimits, reserveLimit } = await import('./requestLimits.js')
  const peer = new PrismaClient({ datasourceUrl: url })
  let created = false
  t.after(async () => {
    try {
      if (created) await prisma.$runCommandRaw({ drop: 'RequestLimit' })
    } finally {
      await Promise.all([prisma.$disconnect(), peer.$disconnect()])
    }
  })
  const existing = await prisma.$runCommandRaw({ listCollections: 1, nameOnly: true }) as { cursor?: { firstBatch?: unknown[] } }
  assert.deepEqual(existing.cursor?.firstBatch, [], '비어 있는 테스트 DB만 사용합니다.')
  // db push가 일반 인덱스를 먼저 만든 경우에도 시작 시 TTL 설정을 복구한다.
  await prisma.$runCommandRaw({ createIndexes: 'RequestLimit', indexes: [{ key: { expiresAt: 1 }, name: 'request_limit_ttl' }] })
  created = true
  await installRequestLimitStorage()
  await installRequestLimitStorage()
  const indexes = await prisma.$runCommandRaw({ listIndexes: 'RequestLimit' }) as { cursor?: { firstBatch?: { expireAfterSeconds?: number }[] } }
  assert.ok(indexes.cursor?.firstBatch?.some(index => index.expireAfterSeconds === 0))

  const second = mongoLimits(peer)
  const results = await Promise.all(Array.from({ length: 24 }, (_, i) =>
    (i % 2 ? reserveLimit : second)('loginId', 'sample', 1)))
  const accepted = results.filter(claim => claim !== null)
  assert.equal(accepted.length, 5)
  await accepted[0]!('refund')
  assert.ok(await reserveLimit('loginId', 'sample'))
  assert.equal(await second('loginId', 'sample', 1), null)
  await accepted[1]!('reset')
  assert.ok(await second('loginId', 'sample', 5))
  await accepted[2]!('reset')
  assert.equal(await reserveLimit('loginId', 'sample'), null)

  for (const [scope, capacity] of [['ip', 1200], ['viewer', 300], ['costly', 30], ['loginIp', 30]] as const) {
    assert.ok(await second(scope, 'sample', capacity - 1))
    assert.equal(await reserveLimit(scope, 'sample', 2), null)
    assert.ok(await reserveLimit(scope, 'sample'))
    assert.equal(await second(scope, 'sample', 1), null)
  }

  // 같은 저장소의 다른 인스턴스에서 쓴 예산이 실제 Fastify·Apollo 요청에도 적용된다.
  const { buildApp } = await import('../app.js')
  const app = await buildApp()
  t.after(() => app.close())
  const execute = (query: string) => app.inject({
    method: 'POST', url: '/graphql', remoteAddress: '127.0.0.2', payload: { query },
  })
  assert.ok(await second('loginIp', '127.0.0.2', 30))
  const limited = await execute('mutation { testLogin(input: { loginId: "", password: "" }) { viewer { id } } }')
  assert.equal(limited.statusCode, 429)
  assert.equal(limited.json().errors[0].extensions.code, 'RATE_LIMITED')
  assert.equal(limited.headers['retry-after'], '60')
  assert.equal((await execute('{ __typename }')).statusCode, 200)
  assert.ok(await second('ip', '127.0.0.2', 1198))
  assert.equal((await execute('{ __typename }')).statusCode, 429)

  // TTL 삭제 전에도 만료된 문서의 제한을 즉시 갱신한다.
  await peer.$runCommandRaw({
    update: 'RequestLimit',
    updates: [{ q: {}, u: { $set: { expiresAt: { $date: '2000-01-01T00:00:00.000Z' } } }, multi: true }],
  })
  assert.ok(await reserveLimit('viewer', 'sample', 300))
  assert.equal(await second('viewer', 'sample', 1), null)
})
