import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { dispatchGeneration, type PreviewTaskClient } from './preview-dispatch.js'
import { previewJobRepository } from './preview-job.repository.js'
import { processPreviewJob, recoverPreviewJobs } from './preview-job.worker.js'

/** 공개 API와 프로세스를 공유하므로 요청 본문을 읽기 전에 Google 호출 계정을 확인한다. */
export function registerPreviewTaskRoutes(app: FastifyInstance, client: PreviewTaskClient) {
  const options = {
    bodyLimit: 1024,
    async onRequest(request: FastifyRequest, reply: FastifyReply) {
      if (!await client.authorize(request.headers.authorization)) return reply.code(401).send()
    },
  }

  // 완료된 작업과 다른 워커가 확보한 작업은 다시 생성하지 않는다.
  app.post('/internal/preview/run', options, async (request, reply) => {
    const jobId = (request.body as { jobId?: unknown } | null)?.jobId
    if (typeof jobId !== 'string' || !/^[a-f0-9]{64}$/.test(jobId)) return reply.code(400).send()
    const job = await previewJobRepository.claim(jobId)
    const retry = job
      ? await processPreviewJob(job) === 'retry'
      : await previewJobRepository.isQueued(jobId)
    return reply.code(retry ? 503 : 204).send()
  })

  // Scheduler가 끊긴 임대를 정리한 뒤 전달이 누락된 작업을 복구한다.
  app.post('/internal/preview/recover', options, async (_request, reply) => {
    await recoverPreviewJobs()
    const pending = await previewJobRepository.pendingDispatch(new Date())
    const generation = dispatchGeneration()
    const cutoff = new Date(Date.now() + 3_600_000)
    let failed = false
    for (let i = 0; i < pending.length; i += 5) {
      const results = await Promise.allSettled(pending.slice(i, i + 5).map(job =>
        job.expiresAt <= cutoff
          ? previewJobRepository.cancelUndelivered(job.id, cutoff)
          : client.enqueue(job.id, generation)))
      if (results.some(result => result.status === 'rejected')) failed = true
    }
    return reply.code(failed ? 503 : 204).send()
  })
}
