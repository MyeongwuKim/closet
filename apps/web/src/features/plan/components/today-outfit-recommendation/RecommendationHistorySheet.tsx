import { recommendationPreview } from './selectionCriteria'
import { lazy, Suspense, useEffect, useState } from 'react'
import { History, Layers, List, LoaderCircle, RefreshCw, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import {
  getOutfitStyleLabel,
  type OutfitStyle,
} from '../../../../constants/styleOptions'
import { seasonLabels } from '../../../../constants/seasons'
import { getColorSchemeLabel } from '../../data/colorSchemes'
import { ClosetItemVisual } from '../../../closet/components/ClosetItemVisual'
import type { TodayRecommendationHistoryEntry } from '../../api/todayOutfitQueries'
import { formatRecommendationHeadline } from '../../utils/todayOutfitRecommendation'

const RecommendationHistoryDeck = lazy(() => import('./RecommendationHistoryDeck'))

interface RecommendationHistorySheetProps {
  entries: TodayRecommendationHistoryEntry[]
  isLoading: boolean
  errorMessage: string | null
  isRetrying: boolean
  onRetry: () => void
  onSelect: (entry: TodayRecommendationHistoryEntry) => void
  onClose: () => void
}

function formatStoredAt(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '저장된 추천'

  return new Intl.DateTimeFormat('ko-KR', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

function RecommendationHistoryCard({
  entry,
  onSelect,
}: {
  entry: TodayRecommendationHistoryEntry
  onSelect: (entry: TodayRecommendationHistoryEntry) => void
}) {
  const recommendation = entry.recommendation
  const preview = recommendationPreview(recommendation)
  const baseItem = recommendation.items.find(
    (item) => item.id === entry.baseItemId,
  )

  return (
    <button
      type="button"
      onClick={() => onSelect(entry)}
      className="flex w-full items-start gap-3 rounded-2xl border border-line bg-white p-2.5 text-left transition hover:border-ink"
      aria-label={`${formatRecommendationHeadline(recommendation.headline)} 추천 설명 열기`}
    >
      <span className="grid size-20 shrink-0 grid-cols-2 grid-rows-2 gap-1 rounded-xl bg-canvas p-1.5">
        {recommendation.items.slice(0, 4).map((item) => (
          <span
            className="flex min-h-0 min-w-0 items-center justify-center overflow-hidden rounded-lg bg-surface"
            key={item.id}
          >
            <ClosetItemVisual item={item} compact />
          </span>
        ))}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-1.5 text-[10px] font-bold text-muted">
          <span>
            {seasonLabels[recommendation.season]} ·{' '}
            {recommendation.style
              ? getOutfitStyleLabel(recommendation.style as OutfitStyle)
              : entry.colorScheme && entry.colorScheme !== 'auto'
                ? getColorSchemeLabel(entry.colorScheme)
                : '옷장 추천'}
          </span>
          <span aria-hidden="true">·</span>
          <span>{formatStoredAt(entry.createdAt)}</span>
        </span>
        <span className="mt-1 line-clamp-2 block text-sm leading-5 font-black">
          {formatRecommendationHeadline(recommendation.headline)}
        </span>
        {baseItem && (
          <span className="mt-1 block truncate text-[10px] font-bold text-accent">
            기준 아이템 · {baseItem.name}
          </span>
        )}
        {preview && (
          <span className="mt-1 line-clamp-2 block text-[11px] leading-4 text-muted">
            {preview}
          </span>
        )}
      </span>
    </button>
  )
}

/** 기록이 하나 이하이면 내용에 맞추고 여러 개면 목록과 카드 보기의 높이를 유지한다. */
export function RecommendationHistorySheet({
  entries,
  isLoading,
  errorMessage,
  isRetrying,
  onRetry,
  onSelect,
  onClose,
}: RecommendationHistorySheetProps) {
  const [view, setView] = useState<'list' | 'cards'>('list')
  const showCards = view === 'cards' && entries.length > 1
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopImmediatePropagation()
      onClose()
    }

    window.addEventListener('keydown', handleKeyDown, { capture: true })
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [onClose])

  return createPortal(
    <div
      className="option-picker-backdrop fixed inset-0 z-[120] flex items-end justify-center bg-ink/20"
      onMouseDown={(event) => {
        event.stopPropagation()
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        className="ai-recommendation-sheet ai-recommendation-sheet--history flex w-full max-w-xl flex-col overflow-hidden rounded-t-[1.75rem] border border-line border-b-0 bg-surface shadow-2xl"
        data-compact={entries.length <= 1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="recommendation-history-title"
      >
        <span className="mx-auto mt-2.5 h-1 w-9 shrink-0 rounded-full bg-line" aria-hidden="true" />
        <header className="flex shrink-0 items-start gap-3 border-b border-line px-5 py-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sage">
            <History size={17} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex min-h-9 items-center justify-between gap-1">
              <h2 id="recommendation-history-title" className="text-base font-semibold">추천 기록</h2>
              {!isLoading && !errorMessage && entries.length > 1 && (
                <button
                  type="button"
                  onClick={() => setView(showCards ? 'list' : 'cards')}
                  className="inline-flex min-h-9 w-24 shrink-0 items-center justify-center gap-1 rounded-full border border-line text-xs font-bold hover:bg-canvas"
                >
                  {showCards ? <List size={15} aria-hidden="true" /> : <Layers size={15} aria-hidden="true" />}
                  {showCards ? '목록 보기' : '카드로 보기'}
                </button>
              )}
            </div>
            <p className="mt-1 break-keep text-xs leading-5 text-muted">
              최근 추천 10개를 보관해요. 코디를 선택하면 추천 이유를 보고 편집할 수 있어요.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-canvas"
            aria-label="추천 기록 닫기"
            autoFocus
          >
            <X size={18} />
          </button>
        </header>

        <div key={view} className="history-view-content min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-4 py-4">
          {errorMessage ? (
            <div className="rounded-2xl border border-line bg-canvas px-5 py-8 text-center">
              <p className="text-sm font-black">추천 기록을 불러오지 못했어요</p>
              <p className="mt-2 text-xs leading-5 text-muted" role="alert">
                {errorMessage}
              </p>
              <button
                type="button"
                onClick={onRetry}
                disabled={isRetrying}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-2 text-xs font-bold disabled:opacity-50"
              >
                <RefreshCw
                  className={isRetrying ? 'animate-spin' : ''}
                  size={14}
                />
                다시 시도
              </button>
            </div>
          ) : isLoading ? (
            <div
              className="flex flex-col items-center rounded-2xl border border-line bg-canvas px-5 py-10 text-center"
              role="status"
              aria-live="polite"
            >
              <LoaderCircle className="animate-spin text-accent" size={23} />
              <p className="mt-3 text-sm font-black">추천 기록 불러오는 중…</p>
            </div>
          ) : entries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-canvas px-5 py-10 text-center">
              <span className="mx-auto flex size-11 items-center justify-center rounded-2xl bg-sage">
                <History size={19} />
              </span>
              <p className="mt-3 text-sm font-black">아직 추천 기록이 없어요</p>
              <p className="mt-1 break-keep text-xs leading-5 text-muted">
                추천 결과는 최근 10개까지 자동으로 저장돼요.
              </p>
            </div>
          ) : showCards ? (
            <Suspense fallback={<p role="status" className="p-4 text-sm text-muted">추천 카드 불러오는 중…</p>}>
              <RecommendationHistoryDeck key={entries.map(({ id }) => id).join(':')} entries={entries} onSelect={onSelect} />
            </Suspense>
          ) : (
            entries.map((entry) => (
              <RecommendationHistoryCard
                key={`${entry.baseItemId ?? 'all'}:${entry.season}:${entry.style}:${entry.colorScheme ?? 'auto'}:${entry.id}`}
                entry={entry}
                onSelect={onSelect}
              />
            ))
          )}
        </div>
      </section>
    </div>,
    document.body,
  )
}
