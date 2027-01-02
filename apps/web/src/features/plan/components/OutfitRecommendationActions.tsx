import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useOutletContext } from 'react-router-dom'
import { Sparkles } from 'lucide-react'
import type { WeatherSnapshot } from '@closet/types'
import type { IconHandle } from '@animateicons/react'
import { HistoryIcon } from '@animateicons/react/lucide/history-icon'
import './OutfitRecommendationActions.css'
import { useKoreaPlannerToday } from '../hooks/useKoreaPlannerToday'
import { getKoreaPlannerTomorrow } from '../utils/plannerWear'
import { recommendationDayLabel } from './today-outfit-recommendation/recommendationFlow'
import { RecommendationHistoryDialog } from './today-outfit-recommendation/RecommendationHistoryDialog'
import { TodayOutfitRecommendationPopover } from './today-outfit-recommendation/TodayOutfitRecommendationPopover'

interface OutfitRecommendationActionsProps {
  placement: 'dock' | 'header' | 'decision'
  showHistory?: boolean
  showRecommendation?: boolean
  /** 이미 배정된 오늘 코디는 선택 유도 배너 없이 변경 행동만 표시한다. */
  isChange?: boolean
  selectedDate?: string
  disabledReason?: string
  chatItems?: { owner: string; itemIds: string[] }
  /** 일간 버튼 옆에 표시하는 선택일 예보. 대화 추천에서는 같은 날짜의 유효한 예보만 사용한다. */
  decisionForecast?: WeatherSnapshot | null
}

/** 각 화면의 상태를 복제하지 않고 공통 탭바 안에 해당 화면의 추천 버튼을 표시한다. */
export function MobileOutfitRecommendation(props: Omit<OutfitRecommendationActionsProps, 'placement' | 'showHistory'>) {
  const slot = useOutletContext<HTMLDivElement | null>()
  return slot && createPortal(<OutfitRecommendationActions placement="dock" showHistory={false} {...props} />, slot)
}

/** 일간은 선택 날짜를 사용하고 나머지 탭에서는 한국 기준 오늘의 새 추천을 연다. */
export function OutfitRecommendationActions({ placement, showHistory = true, showRecommendation = true, isChange = false, selectedDate, disabledReason, chatItems, decisionForecast }: OutfitRecommendationActionsProps) {
  const [isRecommendationOpen, setIsRecommendationOpen] = useState(false)
  const [isHistoryOpen, setIsHistoryOpen] = useState(false)
  const historyIconRef = useRef<IconHandle>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const today = useKoreaPlannerToday()
  const date = selectedDate ?? today
  const mode = date === today ? 'today' : date === getKoreaPlannerTomorrow(today) ? 'tomorrow' : 'selected'
  const dayLabel = recommendationDayLabel(mode, date)
  const actionLabel = chatItems ? (chatItems.itemIds.length === 1 ? '이 옷으로 추천' : '선택한 옷으로 추천')
    : mode !== 'today' ? `${dayLabel} 코디 추천` : isChange ? 'AI 코디 변경' : 'AI 코디 추천'
  const dockLabel = chatItems ? '이 옷으로' : mode === 'tomorrow' ? '내일 코디' : 'AI 코디'
  const inHeader = placement === 'header'
  const isDecision = placement === 'decision'

  function closeRecommendation() {
    setIsRecommendationOpen(false)
    // 모달을 제거하고 하단 탭이 다시 표시된 뒤에 초점을 복원한다.
    if (placement === 'dock') window.requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }))
  }

  return (
    <>
      {(showHistory || showRecommendation) && <div
        className={isDecision ? 'today-decision-action shrink-0' : inHeader ? 'flex shrink-0 items-center gap-2' : undefined}
        role="group"
        aria-label={placement === 'dock' ? '코디 추천' : 'AI 코디 추천과 기록'}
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
          ref={triggerRef}
          onClick={() => setIsRecommendationOpen(true)}
          className={isDecision ? 'ai-recommendation-button today-decision-button' : `ai-recommendation-button rounded-full ${inHeader ? 'min-h-11 gap-1.5 px-3' : 'flex-col gap-0.5'}`}
          disabled={Boolean(disabledReason)}
          title={disabledReason ?? (placement === 'dock' ? actionLabel : undefined)}
          aria-description={disabledReason}
          aria-label={actionLabel}
          aria-expanded={isRecommendationOpen}
          aria-haspopup="dialog"
        >
          {placement === 'dock' ? (
            <svg width="24" height="22" viewBox="0 0 28 25" aria-hidden="true">
              <path d="M12 2C4 2 1 6 1 12Q1 16 5 19L4 23L10 21Q24 22 24 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M13 5Q13.6 11 19 11Q13.6 12 13 17Q12.4 12 7 11Q12.4 10 13 5" />
              <path className="recommendation-spark" d="M22 0Q22.6 5 27 5Q22.6 5.6 22 10Q21.4 5.6 17 5Q21.4 4.4 22 0" />
            </svg>
          ) : <Sparkles size={inHeader ? 17 : 18} aria-hidden="true" />}
          {isDecision ? (
            <>
              <span>{isChange ? 'AI로 변경' : actionLabel}</span>
              {decisionForecast?.date === date && (
                <span className="shrink-0 border-l border-white/40 pl-2 text-xs tabular-nums">
                  {decisionForecast.minTemperatureC}°–{decisionForecast.maxTemperatureC}°
                </span>
              )}
            </>
          ) : (
            <span className="text-xs">
              {inHeader ? 'AI 추천' : dockLabel}
            </span>
          )}
        </button>}
      </div>}

      {isRecommendationOpen && (
        <TodayOutfitRecommendationPopover
          key={date}
          date={date}
          mode={mode}
          initialChatItems={chatItems}
          initialWeather={decisionForecast?.date === date ? decisionForecast : undefined}
          onClose={closeRecommendation}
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
