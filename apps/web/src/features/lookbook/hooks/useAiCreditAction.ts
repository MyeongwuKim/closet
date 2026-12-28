import { useEffect, useRef, useState } from 'react'
import type { AiCreditKind } from '@closet/types'
import { useQueryClient } from '@tanstack/react-query'
import { useMeQuery } from '../../settings/api/profileQueries'
import { useUiStore } from '../../../stores/useUiStore'
import { usePreviewCreditsQuery } from '../api/previewCreditQueries'
import { confirmAiCredit, requireAiCredit } from '../api/requireAiCredit'

/**
 * AI 버튼에 표시할 잔액을 읽고, 사용권이 필요한 버튼은 0회일 때 광고 동작으로 표시한다.
 * 기존 결과는 바로 연다. 새 iOS 룩북은 표시된 잔액으로 확인한 뒤 추가 조회 없이 접수한다.
 * 다른 사용권 버튼은 클릭 시 최신 잔액과 광고 지급을 확인한다.
 * 잔액은 React Query에서 읽고 직접 복사하지 않는다.
 */
export function useAiCreditAction(kind: AiCreditKind, requiresCredit = true, confirmInQuery = false) {
  const credits = usePreviewCreditsQuery(true, kind)
  const me = useMeQuery()
  const client = useQueryClient()
  const pushToast = useUiStore((state) => state.pushToast)
  // 현재 버튼의 확인 요청. 화면 종료 시 광고 안내를 닫고 늦게 끝난 확인이 작업을 시작하지 않게 한다.
  const activeRequest = useRef<AbortController | null>(null)
  const [isPending, setIsPending] = useState(false)
  useEffect(() => () => { activeRequest.current?.abort() }, [])

  /** 사용권이 0회면 충전 선택을 열고, 광고 지급 뒤 새 클릭을 기다린다. 비동기 잔액 확인 중에는 중복 실행을 막는다. */
  const execute = async (action: () => void | Promise<void>) => {
    const canSubmitPreviewImmediately = kind === 'preview' && window.ClosetNative?.requestPreviewStart &&
      (credits.data?.totalRemaining ?? 0) > 0
    if (!requiresCredit) { await action(); return }
    if (activeRequest.current) return
    if (!me.data) return
    const request = new AbortController()
    activeRequest.current = request
    setIsPending(true)
    try {
      const ready = canSubmitPreviewImmediately || await requireAiCredit(client, me.data.id, kind, request.signal)
      if (!ready) return
      // 오늘 추천은 무료 조건 조회와 결과 재사용 여부를 판단한 뒤 쿼리에서 한 번만 묻는다.
      if (!confirmInQuery && !await confirmAiCredit(client, me.data.id, kind, request.signal)) return
      if (!request.signal.aborted) await action()
    } catch (error) {
      if (!request.signal.aborted) pushToast(error instanceof Error ? error.message : '이용 횟수를 확인하지 못했어요.', 'error')
    } finally {
      if (activeRequest.current === request) activeRequest.current = null
      if (!request.signal.aborted) setIsPending(false)
    }
  }

  return {
    remainingCredits: credits.data?.totalRemaining,
    capacity: credits.data?.capacity,
    requiresAd: requiresCredit && credits.data?.totalRemaining === 0,
    usesWallet: Boolean(credits.data?.capacity),
    isChecking: requiresCredit && credits.isPending,
    isPending,
    execute,
  }
}
