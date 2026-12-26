import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { WardrobeItem, WeatherSnapshot } from '@closet/types'
import { History, Sparkles, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { trapDialogFocus } from '../../../../lib/dialogFocus'
import { ClosetItemVisual } from '../../../closet/components/ClosetItemVisual'
import { useTodayOutfitRecommendationFlow } from '../../hooks/useTodayOutfitRecommendationFlow'
import { RecommendationHistoryDialog } from './RecommendationHistoryDialog'
import { RecommendationPlannerStatus } from './RecommendationPlannerStatus'
import { getSeasonForDate } from './recommendationFlow'
import { RecommendationRequestStep } from './steps/RecommendationRequestStep'
import { RecommendationIntroStep } from './steps/RecommendationIntroStep'
import { RecommendationResultStep } from './steps/RecommendationResultStep'
import { RecommendationSeasonStep } from './steps/RecommendationSeasonStep'
import { RecommendationReadinessStatus } from './RecommendationReadinessStatus'
import { recommendationDayLabels, type RecommendationMode } from './recommendationFlow'

interface TodayOutfitRecommendationPopoverProps {
  date: string
  baseItem?: WardrobeItem
  mode?: RecommendationMode
  initialWeather?: WeatherSnapshot
  onClose: () => void
  onApplied?: () => void
}

/** 기준 옷 또는 날짜의 날씨로 코디를 추천하고, 열린 시트에서 해당 날짜의 추천 기록을 확인한다. */
export function TodayOutfitRecommendationPopover({
  date,
  baseItem: initialItem,
  mode = 'today',
  initialWeather,
  onClose,
  onApplied,
}: TodayOutfitRecommendationPopoverProps) {
  const [request, setRequest] = useState('')
  const [pickedId, setPickedId] = useState<string>()
  const [requestedItem, setRequestedItem] = useState<WardrobeItem>()
  const baseItem = initialItem ?? requestedItem
  const navigate = useNavigate()
  const popoverRef = useRef<HTMLElement>(null)
  const historyButtonRef = useRef<HTMLButtonElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const [isHistoryOpen, setIsHistoryOpen] = useState(false)
  const {
    step,
    seasonChoice,
    selectedSeason,
    meQuery,
    plannerWeekQuery,
    hasScheduledOutfit,
    weather,
    locationWeather,
    actions,
  } = useTodayOutfitRecommendationFlow({ date, baseItem: initialItem, mode, initialWeather })
  const dayLabel = recommendationDayLabels[mode]

  useLayoutEffect(() => {
    const opener = document.activeElement
    closeButtonRef.current?.focus({ preventScroll: true })
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || (event.key !== 'Escape' && event.key !== 'Tab')) return

      // 기록과 설명이 별도 포털에 열려도 최상위 창 안에서만 Tab으로 이동한다.
      const dialogs = document.querySelectorAll<HTMLElement>(':is([role="dialog"], [role="alertdialog"])[aria-modal="true"]')
      const top = dialogs.item(dialogs.length - 1)
      if (event.key === 'Tab') trapDialogFocus(event, top)
      else if (top === popoverRef.current) onClose()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose])

  const openCloset = () => {
    onClose()
    navigate('/closet')
  }

  let stepContent
  let sheetStage: 'intro' | 'season' | 'waiting' | 'result'
  const usesWeather = seasonChoice === 'current-weather'
  const returnToRequest = () => {
    setRequestedItem(undefined)
    actions.showRequest()
  }
  const onResultBack = requestedItem ? returnToRequest : baseItem
    ? (baseItem.seasons.length > 1 ? actions.showSeasons : undefined)
    : (usesWeather ? actions.showIntro : actions.showSeasons)

  if (step === 'request') {
    sheetStage = 'intro'
    stepContent = (
      <RecommendationRequestStep text={request} onChange={setRequest} onBack={actions.showIntro}
        pickedId={pickedId} onPick={setPickedId}
        onSelect={item => {
          setPickedId(item.id)
          setRequestedItem(item)
          const current = getSeasonForDate(date)
          actions.selectSeason(item.seasons.includes(current) ? current : item.seasons[0] ?? current)
        }} />
    )
  } else if (step === 'intro') {
    sheetStage = 'intro'
    stepContent = (
      <RecommendationIntroStep
        dayLabel={dayLabel}
        onRequest={actions.showRequest}
        onRecommendWithWeather={() => actions.selectSeason('current-weather')}
        onChooseConditions={actions.showSeasons}
      />
    )
  } else if (step === 'season' || !seasonChoice || !selectedSeason) {
    sheetStage = 'season'
    stepContent = (
      <RecommendationSeasonStep
        mode={mode}
        registeredSeasons={baseItem?.seasons}
        onBack={baseItem ? onClose : actions.showIntro}
        onSelect={actions.selectSeason}
      />
    )
  } else if (
    !meQuery.data || meQuery.isError ||
    (usesWeather && (!weather || locationWeather.isLoading))
  ) {
    sheetStage = 'waiting'
    const weatherError = usesWeather ? locationWeather.errorMessage : null
    stepContent = (
      <RecommendationReadinessStatus
        isLoading={meQuery.isLoading || locationWeather.isLoading}
        errorMessage={weatherError ?? (meQuery.isError ? '계정 정보를 불러오지 못했어요.' : null)}
        onRetry={() => {
          if (weatherError) locationWeather.actions.retry()
          else void meQuery.refetch()
        }}
        onBack={baseItem ? onClose : actions.showSeasons}
        backLabel={baseItem ? '닫기' : '조건 바꾸기'}
        loadingMessage={mode === 'tomorrow' ? '내일 예보와 추천에 필요한 정보를 확인하고 있어요' : undefined}
      />
    )
  } else if (plannerWeekQuery.isError || !plannerWeekQuery.data) {
    sheetStage = 'waiting'
    stepContent = (
      <RecommendationPlannerStatus
        dayLabel={dayLabel}
        isError={plannerWeekQuery.isError}
        isRetrying={plannerWeekQuery.isFetching}
        onRetry={() => void plannerWeekQuery.refetch()}
      />
    )
  } else {
    sheetStage = 'result'
    stepContent = (
      <RecommendationResultStep
        viewerId={meQuery.data.id}
        date={date}
        season={selectedSeason}
        hasScheduledOutfit={hasScheduledOutfit}
        mode={mode}
        includeAlternatives={Boolean(requestedItem)}
        baseItemId={baseItem?.id}
        weather={usesWeather ? weather : null}
        onOpenCloset={openCloset}
        onOpenLookbook={onClose}
        onBack={onResultBack}
        onApplied={onApplied ?? onClose}
      />
    )
  }

  return createPortal(
    <div
      className={`fixed inset-0 flex items-end justify-center bg-ink/20 ${mode === 'tomorrow' ? 'z-[85]' : baseItem ? 'z-[70]' : 'z-[60]'}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        ref={popoverRef}
        className="ai-recommendation-sheet ai-recommendation-sheet--flow relative flex w-full max-w-xl flex-col overflow-hidden rounded-t-[1.75rem] border border-line border-b-0 bg-surface shadow-[0_-12px_48px_rgba(27,27,24,0.16)]"
        data-stage={sheetStage}
        data-base-item={baseItem ? 'true' : undefined}
        role="dialog"
        aria-modal="true"
        aria-label={initialItem ? '이 옷으로 AI 코디 추천' : `${dayLabel}의 AI 코디 추천`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <span className="mx-auto mt-2.5 h-1 w-9 shrink-0 rounded-full bg-line [@media(orientation:landscape)_and_(max-height:500px)]:hidden" aria-hidden="true" />
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-5 pt-2 pb-3 [@media(orientation:landscape)_and_(max-height:500px)]:py-1">
          <div className="min-w-0">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold">
              <Sparkles className="text-brand-secondary-ink" size={16} /> {mode === 'tomorrow' ? '내일 코디 추천' : 'AI 추천 코디'}
            </h2>
            <p className="mt-0.5 truncate text-[11px] text-muted [@media(orientation:landscape)_and_(max-height:500px)]:hidden">
              {baseItem ? '이 옷을 포함한 코디를 추천해요.' : '옷장에 등록한 옷으로 추천해요.'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {mode === 'today' && (
              <button
                type="button"
                ref={historyButtonRef}
                onClick={() => setIsHistoryOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-[11px] font-bold text-muted transition hover:border-ink hover:text-ink"
                aria-label="추천 기록 보기"
              >
                <History size={14} />
                기록
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-canvas"
              aria-label="AI 코디 추천 닫기"
              ref={closeButtonRef}
            >
              <X size={18} />
            </button>
          </div>
        </header>
        {baseItem && (
          <div className="flex shrink-0 items-center gap-2.5 border-b border-line bg-sage/40 px-4 py-2.5 [@media(orientation:landscape)_and_(max-height:500px)]:py-1">
            <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface [@media(orientation:landscape)_and_(max-height:500px)]:size-8">
              <ClosetItemVisual item={baseItem} compact />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-muted">기준 아이템 · 추천에 항상 포함</p>
              <p className="mt-0.5 truncate text-xs font-black">{baseItem.name}</p>
            </div>
          </div>
        )}
        <div key={step} className="min-h-0 flex-1 overflow-y-auto px-5 py-4 [&>section]:mt-0">
          {stepContent}
        </div>
      </section>
      {isHistoryOpen && (
        <RecommendationHistoryDialog
          date={date}
          baseItemId={baseItem?.id}
          scope={baseItem ? 'current' : 'all'}
          onClose={() => {
            setIsHistoryOpen(false)
            historyButtonRef.current?.focus({ preventScroll: true })
          }}
        />
      )}
    </div>,
    document.body,
  )
}
