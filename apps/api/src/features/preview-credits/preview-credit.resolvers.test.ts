import assert from 'node:assert/strict'
import test from 'node:test'
import { buildApp } from '../../app.js'
import { previewCreditService } from './preview-credit.service.js'
import { previewCreditRepository } from './preview-credit.repository.js'
import { canRefillTestAiCredits } from './preview-credit-policy.js'
import { previewCreditResolvers } from './preview-credit.resolvers.js'
import type { GraphQLContext } from '../../graphql/context.js'

test('생성권 조회·광고 접수·로컬 보상도 로그인 없이 실행되지 않는다', async (t) => {
  const app = await buildApp()
  t.after(() => app.close())
  for (const query of ['query { aiCreditHistory { id kind delta balance createdAt } }', 'query { previewCredits(kind: recommendation) { totalRemaining } }', 'mutation { startPreviewReward(kind: recommendation) { id } }', 'query { previewCredits { totalRemaining } }', 'query { previewRewardSession(id: "test-session") { id } }', 'mutation { startPreviewReward { id } }', 'mutation { markPreviewRewardWatched(id: "test-session") { id } }', 'mutation { completeTestPreviewReward(id: "test-session") { id } }', 'mutation { refillTestAiCredits { totalRemaining } }']) {
    const response = await app.inject({ method: 'POST', url: '/graphql', payload: { query } })
    assert.equal(response.json().errors?.[0]?.extensions?.code, 'UNAUTHENTICATED')
  }
})

test('테스트 충전은 운영 모드에서 저장소 접근 전에 차단된다', async (t) => {
  const before = process.env.NODE_ENV
  process.env.NODE_ENV = 'production'
  t.after(() => { if (before === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = before })
  const refill = t.mock.method(previewCreditRepository, 'refillForTest', async () => {})
  assert.equal(canRefillTestAiCredits(), false)
  await assert.rejects(previewCreditService.refillForTest('user'), { code: 'TEST_CREDIT_REFILL_DISABLED' })
  assert.equal(refill.mock.callCount(), 0)
})

test('개발용 충전은 요청 인자가 아닌 로그인한 계정의 지갑만 변경한다', async (t) => {
  const before = process.env.NODE_ENV
  process.env.NODE_ENV = 'development'
  t.after(() => { if (before === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = before })
  const users: string[] = []
  t.mock.method(previewCreditRepository, 'refillForTest', async (userId: string) => { users.push(userId) })
  t.mock.method(previewCreditRepository, 'balance', async (userId: string) => {
    assert.equal(userId, 'current-user')
    return { freeRemaining: 5, rewardRemaining: 0, totalRemaining: 5, capacity: 5, nextRefillAt: null, serverNow: new Date().toISOString(), resetsAt: new Date().toISOString(), adRewardsRemaining: null, rewardMode: 'test' as const, pendingRewardSessionId: null, testRefillAvailable: true }
  })
  const context = { getViewer: async () => ({ id: 'current-user' }) } as GraphQLContext
  const result = await previewCreditResolvers.Mutation.refillTestAiCredits(null, { userId: 'other-user' }, context)
  assert.deepEqual(users, ['current-user'])
  assert.equal((result as { totalRemaining: number }).totalRemaining, 5)
})

test('Cloud Run 테스트 충전은 테스트 광고를 켠 개발 서비스에서만 허용한다', (t) => {
  t.mock.property(process, 'env', { ...process.env, NODE_ENV: 'production', K_SERVICE: 'wearroom-api-dev', ADMOB_REWARD_MODE: 'test' })
  assert.equal(canRefillTestAiCredits(), true)
  process.env.ADMOB_REWARD_MODE = 'production'
  assert.equal(canRefillTestAiCredits(), false)
  process.env.ADMOB_REWARD_MODE = 'test'
  process.env.K_SERVICE = 'wearroom-api'
  assert.equal(canRefillTestAiCredits(), false)
})

test('테스트 보상은 운영 모드에서 DB 조회 전에 차단된다', async (t) => {
  const before = process.env.NODE_ENV
  process.env.NODE_ENV = 'production'
  t.after(() => { if (before === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = before })
  await assert.rejects(previewCreditService.completeTestReward('user', 'session-test'), { code: 'TEST_REWARD_DISABLED' })
})

test('사용권 내역은 조회 인자와 관계없이 로그인한 계정의 공개 필드만 반환한다', async (t) => {
  const entry = { id: 'a', kind: 'PREVIEW' as const, delta: -1, balance: 3, createdAt: new Date() }
  t.mock.method(previewCreditRepository, 'history', async (userId: string) => {
    assert.equal(userId, 'current-user')
    return [{ ...entry, userId }]
  })
  const context = { getViewer: async () => ({ id: 'current-user' }) } as GraphQLContext
  const result = await previewCreditResolvers.Query.aiCreditHistory(null, { userId: 'other-user' }, context)
  assert.deepEqual(result, [{ ...entry, createdAt: entry.createdAt.toISOString() }])
})
