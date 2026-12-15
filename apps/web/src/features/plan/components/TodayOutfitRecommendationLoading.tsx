import { RecommendationIllustration } from './today-outfit-recommendation/RecommendationChatUi'
import { Sparkles } from 'lucide-react'

export function TodayOutfitRecommendationLoading({ dayLabel = '오늘' }: { dayLabel?: '오늘' | '내일' }) {
  return (
    <section
      className="flex h-full flex-col items-center justify-center bg-surface py-2 text-center"
      role="status"
      aria-live="polite"
      aria-label={`내 옷장에서 ${dayLabel}의 코디를 고르고 있어요`}
    >
      <RecommendationIllustration />
      <span className="relative mt-6 flex size-12 items-center justify-center rounded-2xl bg-sage">
        <span className="absolute inset-0 animate-ping rounded-2xl bg-sage opacity-40 motion-reduce:animate-none" />
        <Sparkles
          className="ai-outfit-loading-sparkles relative"
          size={21}
          aria-hidden="true"
        />
      </span>
      <h3 className="mt-3 text-sm font-semibold">{dayLabel}의 조합을 고르고 있어요</h3>
      <p className="mt-1 text-xs leading-5 text-muted">
        옷장과 스타일 취향을 살펴보는 중이에요
        <span className="ml-1 inline-flex gap-0.5" aria-hidden="true">
          <span className="ai-outfit-loading-dot">.</span>
          <span className="ai-outfit-loading-dot">.</span>
          <span className="ai-outfit-loading-dot">.</span>
        </span>
      </p>
    </section>
  )
}
