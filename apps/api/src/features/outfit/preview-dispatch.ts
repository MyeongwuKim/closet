import { ServiceError } from '../../graphql/errors.js'
import { createPreviewTaskClient } from './preview-task-client.js'

export type PreviewTaskClient = ReturnType<typeof createPreviewTaskClient>
let client: PreviewTaskClient | undefined

/** 설정이 없는 로컬 환경에서는 다른 API를 유지하고 룩북 접수만 막는다. */
export function configurePreviewDispatch(env: NodeJS.ProcessEnv) {
  client = env.PREVIEW_TASK_QUEUE || env.PREVIEW_TASK_ORIGIN || env.PREVIEW_TASK_SERVICE_ACCOUNT
    ? createPreviewTaskClient(env)
    : undefined
  return client
}

/** 작업과 사용권을 예약하기 전에 전달 수단이 준비됐는지 확인한다. */
export function requirePreviewTasks() {
  if (!client) throw new ServiceError('룩북 생성 서버 설정을 확인해주세요.', 'AI_CONFIGURATION_ERROR')
  return client
}

/** 접수와 복구가 겹쳐도 같은 1시간 구간에는 같은 작업 이름을 쓴다. */
export function dispatchGeneration() {
  return Math.floor(Date.now() / 3_600_000)
}

/** DB 접수 이후 전달 실패는 예약을 취소하지 않는다. 복구 경로가 같은 작업을 다시 전달한다. */
export async function dispatchPreviewJob(tasks: PreviewTaskClient, jobId: string) {
  try {
    await tasks.enqueue(jobId, dispatchGeneration())
  } catch {
    console.warn('[preview-job] task dispatch pending recovery', { jobId })
  }
}
