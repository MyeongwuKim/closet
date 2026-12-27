import { Check, LoaderCircle } from 'lucide-react'
import { RecommendationIllustration } from './today-outfit-recommendation/RecommendationChatUi'
import './TodayOutfitRecommendationLoading.css'

/** 추천 요청이 실제로 시작됐을 때만 준비 단계를 완료로 표시한다. */
export function TodayOutfitRecommendationLoading({ dayLabel, fetching }: { dayLabel: '오늘' | '내일'; fetching: boolean }) {
  return (
    <section
      className="flex h-full min-h-0 flex-col items-center justify-center gap-4 bg-surface py-2 text-center"
      role="status" aria-live="polite" aria-atomic="true"
      aria-label={`내 옷장에서 ${dayLabel}의 코디를 고르고 있어요`}
    >
      <div className="recommendation-search-art w-full [@media(max-height:620px)]:hidden">
        <RecommendationIllustration />
      </div>
      <h3 className="text-base font-semibold">
        {fetching ? `${dayLabel}의 조합을 고르고 있어요` : '옷장과 착용 기록을 확인하고 있어요'}
      </h3>
      <div aria-hidden="true" className="flex items-center gap-2 text-xs font-medium text-muted">
        <span className="inline-flex items-center gap-1 text-accent">
          {fetching ? <Check size={15} /> : <LoaderCircle size={15} className="motion-safe:animate-spin" />}
          옷장 확인
        </span>
        <span className="h-px w-5 bg-line" />
        <span className={`inline-flex items-center gap-1 ${fetching ? 'text-accent' : ''}`}>
          {fetching && <LoaderCircle size={15} className="motion-safe:animate-spin" />}
          코디 추천
        </span>
      </div>
    </section>
  )
}
