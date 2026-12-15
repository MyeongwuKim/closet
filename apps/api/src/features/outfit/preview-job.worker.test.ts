import assert from 'node:assert/strict'
import test from 'node:test'
import type { AiPreviewJob } from '@prisma/client'
import { ServiceError } from '../../graphql/errors.js'
import { aiExecutor, createAiExecutor } from '../../lib/ai/ai-execution.js'
import { imageService } from '../image/image.service.js'
import { imageRepository } from '../image/image.repository.js'
import { pushService } from '../push/push.service.js'
import { outfitPreviewService } from './outfit-preview.service.js'
import { previewJobRepository } from './preview-job.repository.js'
import { processPreviewJob, recoverPreviewJobs, startPreviewWorker } from './preview-job.worker.js'

const job: AiPreviewJob & { leaseToken: string } = {
  creditDayId: null, creditSource: null, creditState: null,
  id: 'job-test', userId: 'viewer-test', requestKeys: ['request-test'], inputKey: 'input-test', fingerprint: 'fingerprint-test',
  selectedItemIds: ['top', 'bottom'], style: null, sourceOutfitId: null, status: 'processing', leaseToken: 'lease-test', leaseUntil: new Date(Date.now() + 90_000),
  requestStartedAt: null, attempts: 1, imageAssetId: null, model: null, errorCode: null, errorMessage: null,
  acknowledgedAt: null, createdAt: new Date(), updatedAt: new Date(), expiresAt: new Date(Date.now() + 86_400_000),
}

test('앱의 상태 조회 없이 워커가 대기 작업을 가져와 이미지를 저장하고 완료 알림을 보낸다', async (t) => {
  t.mock.method(aiExecutor, 'run', createAiExecutor().run)
  t.mock.method(previewJobRepository, 'expired', async () => [])
  t.mock.method(previewJobRepository, 'claim', async () => ({ ...job, sourceOutfitId: 'outfit-test' }))
  t.mock.method(previewJobRepository, 'markRequestStarted', async () => ({ count: 1 }))
  t.mock.method(outfitPreviewService, 'generate', async (...[_user, _ids, _style, options]: Parameters<typeof outfitPreviewService.generate>) => {
    assert.equal(options?.varyPreviousShot, true)
    assert.equal(options?.mobileOutput, process.env.LOOKBOOK_OUTPUT_MODE !== 'original')
    await options?.onBeforeRequest?.()
    return { imageBase64: 'fixture', mimeType: 'image/png', model: 'model-test', lookbookShotIndex: 2 }
  })
  const timings = t.mock.method(console, 'info', () => {})
  const stored = t.mock.method(imageService, 'storeGeneratedImage', async (...[_owner, input]: Parameters<typeof imageService.storeGeneratedImage>) => {
    assert.equal(input.temporary, undefined)
    assert.equal(input.jobId, job.id)
    assert.equal(input.metadata?.lookbookShotIndex, 2)
    return { id: 'asset-test', retention: 'permanent', expiresAt: null } as Awaited<ReturnType<typeof imageService.storeGeneratedImage>>
  })
  const completed = t.mock.method(previewJobRepository, 'complete', async () => {
    assert.equal(stored.mock.callCount(), 1)
    return { count: 1 }
  })
  const push = t.mock.method(pushService, 'sendCompletion', async (userId: string, kind: string, data?: Record<string, string>) => {
    assert.equal(completed.mock.callCount(), 1)
    assert.equal(userId, job.userId)
    assert.equal(kind, 'outfit-preview')
    assert.equal(data?.previewAssetId, 'asset-test')
    const path = new URL(data?.path ?? '', 'https://example.test')
    assert.equal(path.pathname, '/lookbook')
    assert.equal(path.searchParams.get('outfit'), 'outfit-test')
    assert.equal(path.searchParams.get('previewAssetId'), 'asset-test')
    assert.equal(path.searchParams.get('previewItems'), 'top,bottom')
    return true
  })
  const stop = startPreviewWorker()
  await stop()
  assert.equal(completed.mock.callCount(), 1)
  assert.equal(completed.mock.calls[0].arguments.length, 3)
  assert.equal(stored.mock.callCount(), 1)
  assert.equal(push.mock.callCount(), 1)
  const timing = timings.mock.calls.find((call) => call.arguments[0] === '[preview-job] image stored')?.arguments[1]
  assert.ok(timing)
  for (const key of ['queueMs', 'prepareMs', 'generationMs', 'storageMs']) assert.ok(timing[key] >= 0)
  assert.ok(!JSON.stringify(timing).includes('viewer-test'))
})

test('만료된 임시 이미지가 남아 있는 중단 작업도 재생성 없이 영구 보관 후 완료 복구한다', async (t) => {
  t.mock.method(previewJobRepository, 'expired', async () => [job])
  t.mock.method(imageRepository, 'findByPreviewJob', async () => ({ id: 'legacy-asset', metadata: { model: 'legacy-model' }, retention: 'temporary', expiresAt: new Date('2020-01-01') }) as unknown as Awaited<ReturnType<typeof imageRepository.findByPreviewJob>>)
  const retained = t.mock.method(imageService, 'retainGeneratedPreview', async (owner: string, id: string) => { assert.equal(owner, job.userId); assert.equal(id, 'legacy-asset') })
  const completed = t.mock.method(previewJobRepository, 'complete', async () => ({ count: 1 }))
  const generate = t.mock.method(outfitPreviewService, 'generate', async () => { throw new Error('재생성 금지') })
  t.mock.method(pushService, 'sendCompletion', async () => true)
  await recoverPreviewJobs()
  assert.equal(retained.mock.callCount(), 1)
  assert.equal(completed.mock.calls[0].arguments[3], true)
  assert.equal(completed.mock.calls[0].arguments.length, 4)
  assert.equal(generate.mock.callCount(), 0)
})

test('작업 임대가 사라졌으면 유료 요청 직전 검사를 통과하지 못한다', async (t) => {
  t.mock.method(aiExecutor, 'run', createAiExecutor().run)
  t.mock.method(previewJobRepository, 'markRequestStarted', async () => ({ count: 0 }))
  const failed = t.mock.method(previewJobRepository, 'fail', async () => ({ count: 0 }))
  let requests = 0
  t.mock.method(outfitPreviewService, 'generate', async (...[_user, _ids, _style, options]: Parameters<typeof outfitPreviewService.generate>) => {
    await options?.onBeforeRequest?.()
    requests += 1
    return { imageBase64: 'fixture', mimeType: 'image/png', model: 'model-test' }
  })
  const store = t.mock.method(imageService, 'storeGeneratedImage', async () => { throw new Error('저장하면 안 됨') })
  const push = t.mock.method(pushService, 'sendFailure', async () => true)
  await processPreviewJob(job)
  assert.equal(requests, 0)
  assert.equal(store.mock.callCount(), 0)
  assert.equal(failed.mock.calls[0]?.arguments[2], 'AI_INTERRUPTED')
  assert.equal(push.mock.callCount(), 0)
})

test('실행 자리가 없으면 실패 알림이나 API 호출 없이 대기열로 돌려보낸다', async (t) => {
  t.mock.method(aiExecutor, 'run', async () => { throw new ServiceError('busy', 'AI_BUSY') })
  const queued = t.mock.method(previewJobRepository, 'requeue', async () => ({ count: 1 }))
  const generate = t.mock.method(outfitPreviewService, 'generate', async () => { throw new Error('호출하면 안 됨') })
  const push = t.mock.method(pushService, 'sendFailure', async () => true)
  await processPreviewJob(job)
  assert.equal(queued.mock.callCount(), 1)
  assert.equal(generate.mock.callCount(), 0)
  assert.equal(push.mock.callCount(), 0)
})
