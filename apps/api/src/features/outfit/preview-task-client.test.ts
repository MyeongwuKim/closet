import assert from 'node:assert/strict'
import test from 'node:test'
import { configurePreviewDispatch, dispatchPreviewJob } from './preview-dispatch.js'
import { GoogleAuth, OAuth2Client } from 'google-auth-library'
import { createPreviewTaskClient } from './preview-task-client.js'

const env = {
  PREVIEW_TASK_QUEUE: 'projects/demo-project/locations/asia-northeast3/queues/preview',
  PREVIEW_TASK_SERVICE_ACCOUNT: 'dispatch@demo-project.iam.gserviceaccount.com',
  PREVIEW_TASK_ORIGIN: 'https://api.example.com',
}

test('잘못된 큐 리소스, HTTPS 대상과 호출 계정은 시작 전에 거부한다', () => {
  for (const key of Object.keys(env)) assert.throws(() => createPreviewTaskClient({ ...env, [key]: 'invalid' }))
})

test('작업 번호만 보내고 같은 이름의 중복 접수만 성공으로 처리한다', async (t) => {
  t.mock.method(GoogleAuth.prototype, 'getAccessToken', async () => 'test-token')
  const send = t.mock.method(globalThis, 'fetch', async (_url: string, _options: RequestInit) => new Response('{}'))
  const client = createPreviewTaskClient(env)
  await client.enqueue('job', 10)
  const [url, options] = send.mock.calls[0].arguments
  assert.equal(url, `https://cloudtasks.googleapis.com/v2/${env.PREVIEW_TASK_QUEUE}/tasks`)
  const { task } = JSON.parse(String(options?.body))
  assert.equal(task.name, `${env.PREVIEW_TASK_QUEUE}/tasks/job-10`)
  assert.equal(task.httpRequest.url, 'https://api.example.com/internal/preview/run')
  assert.deepEqual(task.httpRequest.oidcToken, {
    audience: env.PREVIEW_TASK_ORIGIN, serviceAccountEmail: env.PREVIEW_TASK_SERVICE_ACCOUNT,
  })
  assert.deepEqual(JSON.parse(Buffer.from(task.httpRequest.body, 'base64').toString()), { jobId: 'job' })
  send.mock.mockImplementation(async () => Response.json({ error: { status: 'ALREADY_EXISTS' } }, { status: 409 }))
  await client.enqueue('job', 10)
  send.mock.mockImplementation(async () => Response.json({ error: { status: 'ABORTED' } }, { status: 409 }))
  await assert.rejects(client.enqueue('job', 10), /registration failed/)
  send.mock.mockImplementation(async () => { throw new Error('private-data') })
  await assert.rejects(client.enqueue('job', 11), { message: 'Preview task registration failed' })
})

test('정확한 대상과 확인된 호출 계정에 발급된 Google ID 토큰만 허용한다', async (t) => {
  const valid = { iss: 'https://accounts.google.com', aud: env.PREVIEW_TASK_ORIGIN,
    email: env.PREVIEW_TASK_SERVICE_ACCOUNT, email_verified: true }
  let payload = valid
  const verify = t.mock.method(OAuth2Client.prototype, 'verifyIdToken', async () => ({ getPayload: () => payload }))
  const client = createPreviewTaskClient(env)
  assert.equal(await client.authorize(undefined), false)
  assert.equal(await client.authorize('Basic token'), false)
  assert.equal(verify.mock.callCount(), 0)
  assert.equal(await client.authorize('Bearer token'), true)
  assert.deepEqual(verify.mock.calls[0].arguments[0], { idToken: 'token', audience: env.PREVIEW_TASK_ORIGIN })
  for (const patch of [{ email: 'other' }, { iss: 'other' }, { aud: 'other' }, { email_verified: false }]) {
    payload = { ...valid, ...patch }
    assert.equal(await client.authorize('Bearer token'), false)
  }
  verify.mock.mockImplementation(async () => { throw new Error('invalid signature') })
  assert.equal(await client.authorize('Bearer token'), false)
})

test('폴링 기본값은 전송하지 않고 잘못된 설정은 거부하며 접수 후 등록 오류는 복구에 맡긴다', async (t) => {
  t.after(() => { configurePreviewDispatch({}) })
  assert.equal(configurePreviewDispatch({}), undefined)
  await dispatchPreviewJob('job')
  assert.throws(() => configurePreviewDispatch({ JOB_DISPATCH_MODE: 'unknown' }))
  assert.throws(() => configurePreviewDispatch({ JOB_DISPATCH_MODE: 'cloud-tasks' }))
  const tasks = configurePreviewDispatch({ ...env, JOB_DISPATCH_MODE: 'cloud-tasks' })
  assert.ok(tasks)
  const enqueue = t.mock.method(tasks, 'enqueue', async () => { throw new Error('unavailable') })
  const warn = t.mock.method(console, 'warn', () => {})
  await dispatchPreviewJob('job')
  assert.equal(enqueue.mock.calls[0].arguments[0], 'job')
  assert.equal(warn.mock.callCount(), 1)
  configurePreviewDispatch({ JOB_DISPATCH_MODE: 'polling' })
  await dispatchPreviewJob('other')
  assert.equal(enqueue.mock.callCount(), 1)
})
