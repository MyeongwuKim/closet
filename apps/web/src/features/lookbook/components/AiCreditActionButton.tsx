import type { ButtonHTMLAttributes, ReactNode } from 'react'
import type { AiCreditKind } from '@closet/types'
import { useAiCreditAction } from '../hooks/useAiCreditAction'

type AiCreditActionButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & {
  kind?: AiCreditKind
  /** 받은 추천 결과나 기존 이미지를 열 때는 false로 지정해 잔액 표시·확인 없이 연다. */
  requiresCredit?: boolean
  /** 버튼 위에 사용권 안내가 있는 경우 버튼 안의 잔액만 생략한다. */
  hasCreditSummary?: boolean
  /** 오늘 추천은 계절·날씨와 캐시 확인 후 실제 요청 직전에 묻는다. */
  confirmInQuery?: boolean
  label: string
  adLabel: string
  onClick: () => void | Promise<void>
  children?: ReactNode
}

/** 생성·추천처럼 사용권이 필요한 동작에만 잔액을 표시한다. 기존 결과 보기는 잔액 표시 없이 열고, 사용권이 필요한 동작은 광고 지급 후 다음 클릭에서 부모 동작을 호출한다. children은 버튼 아이콘이다. */
export function AiCreditActionButton({ kind = 'preview', requiresCredit = true, hasCreditSummary = false, confirmInQuery, label, adLabel, onClick, disabled, children, ...props }: AiCreditActionButtonProps) {
  const action = useAiCreditAction(kind, requiresCredit, confirmInQuery)
  const isCheckingCredit = requiresCredit && (action.isPending || action.isChecking)
  const creditBalance = !requiresCredit || action.remainingCredits === undefined ? null : action.capacity ? `${action.remainingCredits}/${action.capacity}` : `${action.remainingCredits}회`
  return (
    <button aria-description={creditBalance ? `남은 AI 사용권 ${creditBalance}` : undefined} {...props} type="button" disabled={disabled || isCheckingCredit} onClick={() => void action.execute(onClick)}>
      {children && <span className="shrink-0">{children}</span>}
      <span className="min-w-0 truncate text-center leading-5">{isCheckingCredit ? '확인 중…' : action.requiresAd ? (action.usesWallet ? '광고 보고 충전' : adLabel) : label}</span>
      {creditBalance && !hasCreditSummary && !action.requiresAd && (
        <span aria-hidden="true" className="shrink-0 rounded-md bg-black/6 px-1.5 py-0.5 text-xs font-bold leading-4 tabular-nums whitespace-nowrap">
          {creditBalance}
        </span>
      )}
    </button>
  )
}
