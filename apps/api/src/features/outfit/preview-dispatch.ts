import { createPreviewTaskClient } from './preview-task-client.js'

export type PreviewTaskClient = ReturnType<typeof createPreviewTaskClient>
let client: PreviewTaskClient | undefined

/** 서버 시작 시 실행 방식을 하나만 선택한다. 잘못된 설정으로 폴링이 켜지지 않게 한다. */
export function configurePreviewDispatch(env: NodeJS.ProcessEnv) {
  const mode = env.JOB_DISPATCH_MODE ?? 'polling'
  if (mode !== 'polling' && mode !== 'cloud-tasks') throw new Error('Invalid JOB_DISPATCH_MODE')
  client = mode === 'cloud-tasks' ? createPreviewTaskClient(env) : undefined
  return client
}

/** 접수와 복구가 겹쳐도 같은 1시간 구간에는 같은 작업 이름을 쓴다. */
export function dispatchGeneration() {
  return Math.floor(Date.now() / 3_600_000)
}

/** DB 접수 이후 전달 실패는 예약을 취소하지 않는다. 복구 경로가 같은 작업을 다시 전달한다. */
export async function dispatchPreviewJob(jobId: string) {
  if (!client) return
  try {
    await client.enqueue(jobId, dispatchGeneration())
  } catch {
    console.warn('[preview-job] task dispatch pending recovery', { jobId })
  }
}
