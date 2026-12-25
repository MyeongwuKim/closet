import { RecommendationIllustration } from '../RecommendationChatUi'
import { AiCreditActionButton } from '../../../../lookbook/components/AiCreditActionButton'
import { PreviewCreditSummary } from '../../../../lookbook/components/PreviewCreditSummary'
import { Sparkles } from 'lucide-react'

interface RecommendationIntroStepProps {
  dayLabel: '오늘' | '내일'
  onRecommendWithWeather: () => void
  onRequest: () => void
  onChooseConditions: () => void
}

/** 대상 날짜의 날씨와 자동 색감으로 바로 추천하거나, 계절을 직접 고르는 시작 단계다. */
export function RecommendationIntroStep({
  dayLabel,
  onRecommendWithWeather,
  onRequest,
  onChooseConditions,
}: RecommendationIntroStepProps) {
  return (
    <section className="flex min-h-full flex-col gap-3 py-1 text-center">
      <div className="flex flex-1 flex-col justify-center">
        <RecommendationIllustration />
        <h3 className="mt-5 text-lg font-semibold tracking-[-0.02em]">
          {dayLabel} 입을 코디를 골라드릴까요?
        </h3>
        <p className="mx-auto mt-1.5 max-w-64 text-sm leading-5 text-muted">
          옷장에서 날씨에 맞는 조합을 골라요.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <PreviewCreditSummary kind="recommendation" />
        <AiCreditActionButton
          kind="recommendation"
          label={`${dayLabel} 날씨로 바로 추천`}
          adLabel="광고 보고 추천받기"
          onClick={onRecommendWithWeather}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand-secondary px-4 py-3 text-sm font-bold text-ink transition hover:bg-brand-secondary-soft"
        >
          <Sparkles size={17} />
        </AiCreditActionButton>
        <button type="button" onClick={onRequest}
          className="min-h-11 rounded-xl border border-line bg-surface px-4 py-2 text-sm font-bold text-ink hover:border-ink">
          원하는 옷을 말해보세요
        </button>
        <button
          type="button"
          onClick={onChooseConditions}
          className="min-h-11 rounded-xl border border-line bg-surface px-4 py-2 text-sm font-bold text-ink transition hover:border-ink"
        >
          조건 바꾸기
        </button>
      </div>
    </section>
  )
}
