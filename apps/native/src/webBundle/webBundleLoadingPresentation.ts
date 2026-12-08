import type { WebBundleProgressStage } from './webBundleTypes'

const messages: Record<WebBundleProgressStage, string> = {
  preparing: '옷장을 준비하고 있어요',
  checking: '옷장을 준비하고 있어요',
  downloading: '새 소식을 옷장에 담고 있어요',
  verifying: '새 소식을 옷장에 담고 있어요',
  extracting: '새 소식을 옷장에 담고 있어요',
  applying: '새 소식을 옷장에 담고 있어요',
  loading: '옷장을 준비하고 있어요',
  rollback: '이전 버전으로 다시 열고 있어요',
  ready: '옷장이 준비됐어요',
}

export function getWebBundleLoadingPresentation(stage: WebBundleProgressStage) {
  return { message: messages[stage] }
}

/** 실제 번들을 업데이트할 때만 진행값으로 브라운 면을 넓힌다. 일반 로그인과 실행에서는 첫 프레임이 준비될 때까지 코랄 화면을 유지한다. */
export function getWebBundleLoadingReveal(stage: WebBundleProgressStage, progress: number, isUpdatingBundle: boolean) {
  if (!isUpdatingBundle) return 0
  if (stage === 'rollback') return 0.72
  if (stage === 'loading' || stage === 'ready') return 0.92
  return Math.max(0, Math.min(0.92, Number.isFinite(progress) ? progress : 0))
}
