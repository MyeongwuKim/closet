import type { TestContext } from 'node:test'
import { configurePreviewDispatch } from './preview-dispatch.js'

/** 작업 접수 테스트에서 실제 Google 인증과 큐 등록을 차단한다. */
export function mockPreviewTasks(t: TestContext) {
  const client = configurePreviewDispatch({
    PREVIEW_TASK_QUEUE: 'projects/test/locations/test/queues/test',
    PREVIEW_TASK_SERVICE_ACCOUNT: 'tasks@test.iam.gserviceaccount.com',
    PREVIEW_TASK_ORIGIN: 'https://api.example.test',
  })!
  t.after(() => { configurePreviewDispatch({}) })
  const send = t.mock.method(client, 'enqueue', async () => {})
  return { client, send }
}
