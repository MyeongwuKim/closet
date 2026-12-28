import { useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'
import type { WeatherSnapshot } from '@closet/types'
import type { IconHandle } from '@animateicons/react'
import { HistoryIcon } from '@animateicons/react/lucide/history-icon'
import './OutfitRecommendationActions.css'
import { useKoreaPlannerToday } from '../hooks/useKoreaPlannerToday'
import { RecommendationHistoryDialog } from './today-outfit-recommendation/RecommendationHistoryDialog'
import { TodayOutfitRecommendationPopover } from './today-outfit-recommendation/TodayOutfitRecommendationPopover'

interface OutfitRecommendationActionsProps {
  placement?: 'floating' | 'header' | 'decision'
  showHistory?: boolean
  showRecommendation?: boolean
  /** 이미 배정된 오늘 코디는 선택 유도 배너 없이 변경 행동만 표시한다. */
  isChange?: boolean
  tomorrowDate?: string
  /** 일간 버튼 옆에 표시하는 선택일 예보. 대화 추천에서는 같은 날짜의 유효한 예보만 사용한다. */
  decisionForecast?: WeatherSnapshot | null
  initialWeather?: WeatherSnapshot
}

/** 추천과 기록 팝업은 기존 경로로 열고, 오늘 화면에서는 추천을 주요 행동으로 표시한다. */
export function OutfitRecommendationActions({ placement = 'floating', showHistory = true, showRecommendation = true, isChange = false, tomorrowDate, initialWeather, decisionForecast }: OutfitRecommendationActionsProps) {
  const [isRecommendationOpen, setIsRecommendationOpen] = useState(false)
  const [isHistoryOpen, setIsHistoryOpen] = useState(false)
  const historyIconRef = useRef<IconHandle>(null)
  const today = useKoreaPlannerToday()
  const date = tomorrowDate ?? today
  const inHeader = placement === 'header'
  const isDecision = placement === 'decision'

  return (
    <>
      {(showHistory || showRecommendation) && <div
        className={isDecision ? 'today-decision-action shrink-0' : inHeader ? 'flex shrink-0 items-center gap-2' : 'fixed right-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-[70] flex items-center gap-2 md:right-6 md:bottom-6'}
        role="group"
        aria-label="AI 코디 추천과 기록"
      >
        {showHistory && <button
          type="button"
          onMouseEnter={() => historyIconRef.current?.startAnimation()} onMouseLeave={() => historyIconRef.current?.stopAnimation()}
          onClick={() => { historyIconRef.current?.startAnimation(); setIsHistoryOpen(true) }}
          className={`flex items-center justify-center rounded-full border border-line bg-surface text-brand-secondary-ink transition hover:border-brand-secondary-ink focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${inHeader ? 'size-10' : 'size-12 shadow-[0_8px_24px_rgba(27,27,24,0.12)]'}`}
          aria-label="AI 코디 추천 기록 열기"
          title="추천 기록"
          aria-expanded={isHistoryOpen}
          aria-haspopup="dialog"
        >
          <HistoryIcon ref={historyIconRef} size={inHeader ? 17 : 19} duration={0.75} aria-hidden="true" />
        </button>}
        {showRecommendation && <button
          type="button"
          onClick={() => setIsRecommendationOpen(current => !current)}
          className={isDecision ? 'ai-recommendation-button today-decision-button' : `ai-recommendation-button rounded-full ${inHeader ? 'min-h-11 gap-1.5 px-3' : 'size-12 md:w-auto md:gap-2 md:px-4'}`}
          aria-label={tomorrowDate ? "내일 코디 추천" : isDecision && isChange ? "AI 코디 변경" : "AI 코디 추천"}
          aria-expanded={isRecommendationOpen}
          aria-haspopup="dialog"
        >
          <Sparkles size={inHeader ? 17 : 18} aria-hidden="true" />
          {isDecision ? (
            <>
              <span>{isChange ? 'AI로 변경' : tomorrowDate ? '내일 코디 추천' : 'AI 코디 추천'}</span>
              {decisionForecast?.date === date && (
                <span className="shrink-0 border-l border-white/40 pl-2 text-xs tabular-nums">
                  {decisionForecast.minTemperatureC}°–{decisionForecast.maxTemperatureC}°
                </span>
              )}
            </>
          ) : (
            <span className={inHeader ? 'text-xs' : 'hidden text-xs md:inline'}>
              {inHeader ? 'AI 추천' : 'AI 코디'}
            </span>
          )}
        </button>}
      </div>}

      {isRecommendationOpen && (
        <TodayOutfitRecommendationPopover
          key={date}
          date={date}
          mode={tomorrowDate ? 'tomorrow' : 'today'}
          initialWeather={initialWeather ?? decisionForecast ?? undefined}
          onClose={() => setIsRecommendationOpen(false)}
        />
      )}
      {isHistoryOpen && (
        <RecommendationHistoryDialog
          key={date}
          date={date}
          scope="all"
          onClose={() => setIsHistoryOpen(false)}
        />
      )}
    </>
  )
}
