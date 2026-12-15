import { RecommendationIllustration } from '../RecommendationChatUi'
import { AiCreditActionButton } from '../../../../lookbook/components/AiCreditActionButton'
import { PreviewCreditSummary } from '../../../../lookbook/components/PreviewCreditSummary'
import { Sparkles } from 'lucide-react'

interface RecommendationIntroStepProps {
  dayLabel: '오늘' | '내일'
  onRecommendWithWeather: () => void
  onChooseConditions: () => void
}

/** 대상 날짜의 날씨와 자동 색감으로 바로 추천하거나, 계절을 직접 고르는 시작 단계다. */
export function RecommendationIntroStep({
  dayLabel,
  onRecommendWithWeather,
  onChooseConditions,
}: RecommendationIntroStepProps) {
  return (
    <section className="flex min-h-full flex-col justify-evenly py-2 text-center">
      <RecommendationIllustration />
      <h3 className="mt-5 text-lg font-semibold tracking-[-0.02em]">
        {dayLabel} 입을 코디를 골라드릴까요?
      </h3>
      <p className="mx-auto mt-1.5 max-w-64 text-sm leading-5 text-muted">
        옷장에서 날씨에 맞는 조합을 골라요.
      </p>
      <div className="mt-3"><PreviewCreditSummary kind="recommendation" /></div>
      <AiCreditActionButton
        kind="recommendation"
        label={`${dayLabel} 날씨로 바로 추천`}
        adLabel="광고 보고 추천받기"
        onClick={onRecommendWithWeather}
        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand-secondary px-4 py-3 text-sm font-bold text-ink transition hover:bg-brand-secondary-soft"
      >
        <Sparkles size={17} />
      </AiCreditActionButton>
      <button
        type="button"
        onClick={onChooseConditions}
        className="mt-2 min-h-11 rounded-xl border border-line bg-surface px-4 py-2 text-sm font-bold text-ink transition hover:border-ink"
      >
        조건 바꾸기
      </button>
    </section>
  )
}
