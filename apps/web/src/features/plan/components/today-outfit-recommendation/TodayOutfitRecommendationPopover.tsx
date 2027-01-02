import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { WardrobeItem, WeatherSnapshot } from '@closet/types'
import { ChevronLeft, History, Plus, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { trapDialogFocus } from '../../../../lib/dialogFocus'
import { ClosetItemVisual } from '../../../closet/components/ClosetItemVisual'
import { useTodayOutfitRecommendationFlow } from '../../hooks/useTodayOutfitRecommendationFlow'
import { RecommendationHistoryDialog } from './RecommendationHistoryDialog'
import { ConversationReply } from './ConversationConfirmation'
import { RecommendationPlannerStatus } from './RecommendationPlannerStatus'
import { useKeyboardViewport } from '../../../lookbook/hooks/useKeyboardViewport'
import { RecommendationRequestStep } from './steps/RecommendationRequestStep'
import { RecommendationIntroStep } from './steps/RecommendationIntroStep'
import { RecommendationResultStep } from './steps/RecommendationResultStep'
import { RecommendationSeasonStep } from './steps/RecommendationSeasonStep'
import { RecommendationReadinessStatus } from './RecommendationReadinessStatus'
import { recommendationDayLabel, type RecommendationMode } from './recommendationFlow'

interface TodayOutfitRecommendationPopoverProps {
  date: string
  baseItem?: WardrobeItem
  /** 옷장에서 고른 옷은 채팅과 동일한 사용권 확인 단계로 연다. */
  initialChatItems?: { owner: string; itemIds: string[] }
  mode?: RecommendationMode
  initialWeather?: WeatherSnapshot
  onClose: () => void
  onApplied?: () => void
}

const itemRequest = '이 옷으로 코디해 줘'

/** 기준 옷 또는 날짜의 날씨로 코디를 추천하고, 열린 시트에서 해당 날짜의 추천 기록을 확인한다. */
export function TodayOutfitRecommendationPopover({
  date,
  baseItem: initialItem,
  initialChatItems,
  mode = 'today',
  initialWeather,
  onClose,
  onApplied,
}: TodayOutfitRecommendationPopoverProps) {
  const [draft, setDraft] = useState<{ owner: string; text: string; itemIds?: string[] } | undefined>(
    () => initialChatItems && { ...initialChatItems, text: itemRequest },
  )

  const baseItem = initialItem
  const keyboard = useKeyboardViewport()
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
  } = useTodayOutfitRecommendationFlow({ date, baseItem: initialItem, mode, initialWeather, startWithRequest: Boolean(initialChatItems) })
  const dayLabel = recommendationDayLabel(mode, date)
  const owner = meQuery.data?.id
  const request = owner && draft?.owner === owner ? draft.text : ''
  const setRequest = (text: string) => { if (owner) setDraft({ owner, text }) }
  useEffect(() => {
    if (draft && owner && owner !== draft.owner) onClose()
  }, [draft, owner, onClose])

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
  const editRequest = (text: string) => {
    setRequest(text)
    actions.showIntro()
  }
  // 뒤로가기와 달리 초안과 직접 고른 옷까지 비운다. 단계 전환 시 대화의 로컬 기록도 해제된다.
  const startConversation = () => {
    setDraft(undefined)
    actions.showIntro()
    closeButtonRef.current?.focus({ preventScroll: true })
  }
  const onResultBack = mode === 'selected' ? actions.showSeasons : step === 'request' ? actions.showIntro : baseItem
    ? (baseItem.seasons.length > 1 ? actions.showSeasons : undefined)
    : (usesWeather ? actions.showIntro : actions.showSeasons)

  if (step === 'request' && request && meQuery.data && plannerWeekQuery.data) {
    sheetStage = 'result'
    stepContent = (
      <RecommendationRequestStep key={meQuery.data.id} text={request} initialItemIds={draft?.itemIds} onMessage={setRequest} date={date} viewerId={meQuery.data.id}
        weather={weather} onEdit={editRequest} hasScheduledOutfit={hasScheduledOutfit}
        onOpenCloset={openCloset} onOpenLookbook={onClose} onApplied={onApplied ?? onClose} />
    )
  } else if (step === 'request') {
    sheetStage = 'waiting'
    stepContent = request && !meQuery.isError && !plannerWeekQuery.isError
      ? <ConversationReply message={request} status="일정을 확인하고 있어요" />
      : <RecommendationPlannerStatus dayLabel={dayLabel} isError={meQuery.isError || plannerWeekQuery.isError}
      isRetrying={meQuery.isFetching || plannerWeekQuery.isFetching}
      onRetry={() => { void meQuery.refetch(); void plannerWeekQuery.refetch() }} />
  } else if (step === 'intro') {
    sheetStage = 'intro'
    stepContent = (
      <RecommendationIntroStep
        dayLabel={dayLabel}
        date={date}
        initialText={draft?.itemIds ? '' : request}
        onPickItem={(item, text) => {
          if (!owner) return
          setDraft({ owner, text: text || itemRequest, itemIds: [item.id] })
          actions.showRequest()
        }}
        onSend={text => { setRequest(text); actions.showRequest() }}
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
        hasForecast={weather?.date === date}
        onBack={baseItem || mode === 'selected' ? onClose : actions.showIntro}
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
        onCancelCredit={onResultBack ?? onClose}
        viewerId={meQuery.data.id}
        date={date}
        season={selectedSeason}
        hasScheduledOutfit={hasScheduledOutfit}
        mode={mode}
        baseItemId={baseItem?.id}
        weather={usesWeather ? weather : null}
        onOpenCloset={openCloset}
        onOpenLookbook={onClose}
        onApplied={onApplied ?? onClose}
      />
    )
  }

  return createPortal(
    <div
      style={keyboard}
      className={`fixed inset-0 flex items-end justify-center bg-ink/20 ${mode === 'tomorrow' ? 'z-[85]' : baseItem ? 'z-[70]' : 'z-[60]'}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        ref={popoverRef}
        className="ai-recommendation-sheet ai-recommendation-sheet--flow relative flex max-h-full w-full max-w-xl flex-col overflow-hidden rounded-t-[1.75rem] border border-line border-b-0 bg-surface shadow-[0_-12px_48px_rgba(27,27,24,0.16)]"
        data-stage={sheetStage}
        role="dialog"
        aria-modal="true"
        aria-label={initialItem ? '이 옷으로 AI 코디 추천' : `${dayLabel}의 AI 코디 추천`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <span className="mx-auto mt-2.5 h-1 w-9 shrink-0 rounded-full bg-line [@media(orientation:landscape)_and_(max-height:500px)]:hidden" aria-hidden="true" />
        <header className="flex shrink-0 items-center justify-between gap-1 border-b border-line bg-surface px-4 py-1 [@media(orientation:landscape)_and_(max-height:500px)]:py-0.5">
          <div className="flex min-w-0 items-center gap-2">
            {(sheetStage === 'result' || step === 'request') && onResultBack && (
              <button type="button" onClick={onResultBack} aria-label="뒤로가기"
                className="-ml-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-canvas">
                <ChevronLeft size={20} />
              </button>
            )}
            {baseItem && (
              <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-canvas">
                <ClosetItemVisual item={baseItem} compact />
              </span>
            )}
            <div className="min-w-0">
              <h2 className="flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold">
                  {mode === 'today' ? 'AI 코디 추천' : `${dayLabel} 코디 추천`}
              </h2>
              {baseItem && <p className="truncate text-xs text-muted" title={baseItem.name}>{baseItem.name}</p>}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {step === 'request' && (
              <button type="button" onClick={startConversation}
                className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-xs font-bold whitespace-nowrap text-accent hover:bg-canvas">
                <Plus aria-hidden size={15} className="max-[360px]:hidden" />
                새 요청
              </button>
            )}
            {mode === 'today' && (
              <button
                type="button"
                ref={historyButtonRef}
                onClick={() => setIsHistoryOpen(true)}
                className="inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-2 text-[11px] font-bold text-muted transition hover:border-ink hover:text-ink"
                aria-label="추천 기록 보기"
              >
                <History size={14} />
                <span className={step === 'request' ? 'max-[360px]:hidden' : undefined}>기록</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-canvas"
              aria-label="AI 코디 추천 닫기"
              ref={closeButtonRef}
            >
              <X size={18} />
            </button>
          </div>
        </header>
        <div key={step} className="min-h-0 flex-1 overflow-y-auto px-4 py-2 [&>section]:mt-0">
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
