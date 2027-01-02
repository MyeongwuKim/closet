import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import Fastify from 'fastify'
import { ServiceError } from '../../graphql/errors.js'
import { aiExecutor } from '../../lib/ai/ai-execution.js'
import { previewJobRepository } from './preview-job.repository.js'
import { registerPreviewTaskRoutes } from './preview-task-routes.js'

const jobId = 'ab'.repeat(32)
const headers = { authorization: 'Bearer test-invoker' }

/** 실제 Google 인증과 DB 대신 요청 헤더 및 작업 확보 시도만 관찰한다. */
async function setup(t: TestContext) {
  const app = Fastify()
  t.after(() => app.close())
  const claim = t.mock.method(previewJobRepository, 'claim', async () => null)
  const isQueued = t.mock.method(previewJobRepository, 'isQueued', async () => false)
  const pending = t.mock.method(previewJobRepository, 'pendingDispatch', async (): Promise<{ id: string }[]> => [])
  const expired = t.mock.method(previewJobRepository, 'expired', async () => [])
  const enqueue = t.mock.fn(async (_id: string, _generation: number) => {})
  await registerPreviewTaskRoutes(app, {
    authorize: async (header) => header === headers.authorization,
    enqueue,
  })
  return { app, claim, isQueued, pending, expired, enqueue }
}

test('내부 실행과 복구 경로는 인증 실패 시 작업을 조회하거나 등록하지 않는다', async (t) => {
  const { app, claim, isQueued, pending, expired, enqueue } = await setup(t)
  for (const url of ['/internal/preview/run', '/internal/preview/recover']) {
    for (const authorization of [undefined, 'Bearer wrong-invoker']) {
      const response = await app.inject({
        method: 'POST', url, headers: authorization ? { authorization } : {}, payload: { jobId },
      })
      assert.equal(response.statusCode, 401)
    }
  }
  assert.equal(claim.mock.callCount(), 0)
  assert.equal(isQueued.mock.callCount(), 0)
  assert.equal(pending.mock.callCount(), 0)
  assert.equal(expired.mock.callCount(), 0)
  assert.equal(enqueue.mock.callCount(), 0)
})

test('작업 번호가 없거나 형식이 다르면 대기열의 다른 작업도 가져오지 않는다', async (t) => {
  const { app, claim } = await setup(t)
  for (const payload of [{}, { jobId: jobId.slice(1) }, { jobId: 'z'.repeat(64) }, { jobId: [jobId] }]) {
    const response = await app.inject({ method: 'POST', url: '/internal/preview/run', headers, payload })
    assert.equal(response.statusCode, 400)
  }
  assert.equal(claim.mock.callCount(), 0)
})

test('이미 처리된 작업이 재전달되면 해당 ID만 확인하고 성공 응답으로 재시도를 끝낸다', async (t) => {
  const { app, claim, enqueue } = await setup(t)
  const response = await app.inject({ method: 'POST', url: '/internal/preview/run', headers, payload: { jobId } })
  assert.equal(response.statusCode, 204)
  assert.deepEqual(claim.mock.calls.map(call => call.arguments), [[jobId]])
  assert.equal(enqueue.mock.callCount(), 0)
})

test('재대기 유예 시간에 도착한 요청은 작업이 유실되지 않도록 재시도를 요청한다', async (t) => {
  const { app, isQueued } = await setup(t)
  isQueued.mock.mockImplementation(async () => true)
  const response = await app.inject({ method: 'POST', url: '/internal/preview/run', headers, payload: { jobId } })
  assert.equal(response.statusCode, 503)
  assert.deepEqual(isQueued.mock.calls[0].arguments, [jobId])
})

test('공유 실행기가 포화 상태면 유료 요청 전에 작업을 대기열로 돌려보내고 재시도를 요청한다', async (t) => {
  const { app, claim } = await setup(t)
  const job = { id: jobId, createdAt: new Date(), attempts: 1, userId: 'viewer', leaseToken: 'lease' }
  claim.mock.mockImplementation(async () => job as NonNullable<Awaited<ReturnType<typeof previewJobRepository.claim>>>)
  t.mock.method(aiExecutor, 'run', async () => { throw new ServiceError('busy', 'AI_BUSY') })
  const requeue = t.mock.method(previewJobRepository, 'requeue', async () => ({ count: 1 }))
  const response = await app.inject({ method: 'POST', url: '/internal/preview/run', headers, payload: { jobId } })
  assert.equal(response.statusCode, 503)
  assert.equal(requeue.mock.callCount(), 1)
  assert.equal(requeue.mock.calls[0].arguments[0], job)
})

test('복구 시 한 건의 등록 실패가 나머지 전달을 막지 않으며 전체 성공 후에만 204를 반환한다', async (t) => {
  const { app, expired, pending, enqueue } = await setup(t)
  const jobs = Array.from({ length: 6 }, (_, i) => ({ id: String(i).repeat(64), expiresAt: new Date(Date.now() + 86_400_000) }))
  pending.mock.mockImplementation(async () => jobs)
  enqueue.mock.mockImplementationOnce(async () => { throw new Error('unavailable') })
  for (const expected of [503, 204]) {
    const response = await app.inject({ method: 'POST', url: '/internal/preview/recover', headers })
    assert.equal(response.statusCode, expected)
    assert.deepEqual(enqueue.mock.calls.map(call => call.arguments[0]), jobs.map(job => job.id))
    assert.equal(new Set(enqueue.mock.calls.map(call => call.arguments[1])).size, 1)
    enqueue.mock.resetCalls()
  }
  assert.equal(expired.mock.callCount(), 2)
})
