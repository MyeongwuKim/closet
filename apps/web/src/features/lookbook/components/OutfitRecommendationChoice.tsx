import { Palette, Shirt, Sparkles, X } from 'lucide-react'
import { AiCreditActionButton } from './AiCreditActionButton'
import { PreviewCreditSummary } from './PreviewCreditSummary'
import './OutfitRecommendationChoice.css'

interface OutfitRecommendationChoiceProps {
  categoryLabel: string
  hasClosetCandidates: boolean
  onClose: () => void
  /** 완료 결과나 진행 중인 요청은 사용권을 다시 확인하지 않고 연다. */
  hasExistingRequest: boolean
  onRecommend: () => void
}

/** 컬러·옷장 추천을 함께 받는 구성과 사용권 잔액을 실행 전에 보여준다. 0개일 때는 공통 충전 팝업을 연다. */
export function OutfitRecommendationChoice({
  categoryLabel,
  hasClosetCandidates,
  onClose,
  hasExistingRequest,
  onRecommend,
}: OutfitRecommendationChoiceProps) {
  return (
    <section
      className="outfit-recommendation-choice"
      role="dialog"
      aria-modal="true"
      aria-labelledby="outfit-style-choice-title"
      aria-describedby="outfit-style-choice-description"
    >
      <header className="flex items-center justify-between gap-2">
        <h2 id="outfit-style-choice-title" className="text-lg font-bold">색상과 옷을 함께 추천해요</h2>
        <button type="button" onClick={onClose} className="grid size-11 shrink-0 place-items-center text-muted"
          aria-label="스타일 제안 선택 닫기">
          <X size={19} aria-hidden="true" />
        </button>
      </header>
      <ul className="outfit-recommendation-choice__features">
        <li><Shirt size={17} aria-hidden="true" />
          {hasClosetCandidates ? `내 옷장에서 어울리는 ${categoryLabel} 찾기` : `옷장에 더 고를 ${categoryLabel} 아이템이 없어요`}
        </li>
        <li><Palette size={17} aria-hidden="true" />어울리는 색상과 추천 이유 보기</li>
      </ul>
      <footer>
        <p id="outfit-style-choice-description" className="text-center text-xs leading-5 text-muted">
          {hasExistingRequest ? '받은 결과는 추가 사용 없이 다시 볼 수 있어요.' : 'AI 사용권 1개로 두 추천을 함께 받아요.'}
        </p>
        <PreviewCreditSummary kind="recommendation" />
        <AiCreditActionButton
          hasCreditSummary
          kind="recommendation"
          requiresCredit={!hasExistingRequest}
          label={hasExistingRequest ? '추천 결과 다시 보기' : '색상·옷장 함께 추천받기'}
          adLabel="광고 보고 사용권 얻기"
          onClick={onRecommend}
          autoFocus
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-secondary px-4 text-xs font-black text-ink disabled:opacity-60"
        >
          <Sparkles size={16} aria-hidden="true" />
        </AiCreditActionButton>
      </footer>
    </section>
  )
}
