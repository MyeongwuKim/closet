import type { QueryClient } from '@tanstack/react-query'
import type { AiCreditKind, PreviewCredits } from '@closet/types'
import { queryKeys } from '../../../lib/queryKeys'
import { getPreviewCredits, previewCreditKeys } from './previewCreditQueries'
import { usePreviewCreditDialogStore } from '../stores/usePreviewCreditDialogStore'

/** 횟수 확인·광고 대기 중 화면을 닫거나 계정이 바뀌면 이전 계정의 작업을 진행하지 않는다. */
function assertActive(client: QueryClient, ownerId: string, signal?: AbortSignal) {
  if (signal?.aborted || client.getQueryData<{ id: string }>(queryKeys.me)?.id !== ownerId) {
    throw new Error('요청이 취소됐어요. 현재 계정에서 다시 시도해주세요.')
  }
}

/**
 * 실행 직전 서버 잔액을 다시 읽어 갱신한다. 잔액이 있으면 true, 0회이면 충전 선택 팝업을 닫은 뒤 false를 반환한다.
 * 광고 보상 후에도 false로 종료해 사용자가 원래 버튼을 다시 눌러 작업을 시작하게 한다. 조회 실패·계정 변경에는 예외를 반환한다. 이 함수는 횟수를 직접 차감하지 않는다.
 */
export async function requireAiCredit(client: QueryClient, ownerId: string, kind: AiCreditKind, signal?: AbortSignal) {
  assertActive(client, ownerId, signal)
  const balance = await getPreviewCredits(kind)
  assertActive(client, ownerId, signal)
  client.setQueryData(previewCreditKeys.balance(ownerId, kind), balance)
  if (balance.totalRemaining > 0) return true

  await askCreditDialog(client, ownerId, kind, signal)
  return false
}

/** 확인을 누른 요청만 진행한다. 충전 후에는 새 클릭이 필요하고, 확인 중 원래 화면이 닫히면 대기를 취소한다. */
async function askCreditDialog(client: QueryClient, ownerId: string, kind: AiCreditKind, signal?: AbortSignal, balance?: number) {
  const dialog = usePreviewCreditDialogStore.getState()
  const answer = dialog.ask(ownerId, balance === undefined ? 'generation' : { confirmBalance: balance }, kind)
  const requestId = usePreviewCreditDialogStore.getState().request?.id
  const cancel = () => { if (requestId) dialog.resolve(requestId, false) }
  signal?.addEventListener('abort', cancel, { once: true })
  const accepted = await answer.finally(() => signal?.removeEventListener('abort', cancel))
  assertActive(client, ownerId, signal)
  return accepted
}

/** 직전 조회 또는 iOS 접수 버튼에 표시한 잔액으로 확인한다. 실제 예약·차감은 서버가 담당한다. */
export async function confirmAiCredit(
  client: QueryClient, ownerId: string, kind: AiCreditKind, signal: AbortSignal,
  inline?: (balance: number, signal: AbortSignal) => Promise<boolean>,
) {
  assertActive(client, ownerId, signal)
  const balance = client.getQueryData<PreviewCredits>(previewCreditKeys.balance(ownerId, kind))?.totalRemaining
  if (!balance || balance < 1) return false
  if (!inline) return askCreditDialog(client, ownerId, kind, signal, balance)
  const accepted = await inline(balance, signal)
  assertActive(client, ownerId, signal)
  return accepted
}
