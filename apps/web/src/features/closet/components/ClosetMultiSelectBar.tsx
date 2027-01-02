import type { WardrobeItem } from '@closet/types'
import { Images, Search, Sparkles, X } from 'lucide-react'
import { useState } from 'react'
import { MobileOutfitRecommendation } from '../../plan/components/OutfitRecommendationActions'
import { TodayOutfitRecommendationPopover } from '../../plan/components/today-outfit-recommendation/TodayOutfitRecommendationPopover'
import { useKoreaPlannerToday } from '../../plan/hooks/useKoreaPlannerToday'
import { canSuggestWardrobeItem } from '../../plan/utils/conversationOutfit'
import { useMeQuery } from '../../settings/api/profileQueries'
import { ClosetItemVisual } from './ClosetItemVisual'

interface ClosetMultiSelectBarProps {
  selectedItems: WardrobeItem[]
  isReady: boolean
  onClear: () => void
  onViewInLookbook: () => void
  onSendToLookbook: () => void
}

export function ClosetMultiSelectBar({
  selectedItems,
  isReady,
  onClear,
  onViewInLookbook,
  onSendToLookbook,
}: ClosetMultiSelectBarProps) {
  const selectedCount = selectedItems.length
  const today = useKoreaPlannerToday()
  // 원피스처럼 한 벌로 완성되는 코디는 기존 직접 만들기 동작을 유지한다.
  const item = !isReady && selectedCount === 1 ? selectedItems[0] : undefined
  const canRecommend = selectedCount > 0 && selectedCount <= 5 &&
    selectedItems.every(piece => piece.seasons.length && canSuggestWardrobeItem(piece, today))
  const anchor = canRecommend ? item : undefined
  const { data: viewer } = useMeQuery(canRecommend)
  const selection = canRecommend && viewer ? { owner: viewer.id, itemIds: selectedItems.map(piece => piece.id) } : undefined
  const [request, setRequest] = useState<{ owner: string; itemId: string }>()
  const unavailable = selectedCount > 5 ? '추천할 옷은 5벌까지 골라 주세요.' : '추천에서 제외된 옷이 있어요.'
  const selectionLabel = `${selectedCount}개 선택`
  const selectedSummary = isReady || item?.name ? selectionLabel : selectedItems.map(piece => piece.name).join(', ')
  const hint = isReady ? '선택한 옷으로 코디를 만들어보세요.' : '이 옷이 들어간 코디를 코디북에서 찾아보세요.'

  return (
    <div className="selection-bar-enter fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] left-4 z-40 rounded-[1.75rem] border border-line bg-surface p-3.5 text-ink shadow-[0_18px_55px_rgba(27,27,24,0.2)] md:right-auto md:bottom-6 md:left-1/2 md:w-[460px] md:-translate-x-1/2">
      <MobileOutfitRecommendation
        key={JSON.stringify(selection)}
        chatItems={selection}
        disabledReason={selection ? undefined : canRecommend ? '계정을 확인하고 있어요.' : unavailable}
      />
      <div className="flex items-center gap-3">
        <div className="flex -space-x-2" aria-hidden="true">
          {selectedItems.slice(0, 3).map((item) => (
            <span
              className="flex size-11 items-center justify-center overflow-hidden rounded-2xl border-2 border-surface bg-canvas p-1 shadow-sm"
              key={item.id}
            >
              <ClosetItemVisual item={item} compact />
            </span>
          ))}
          {selectedCount > 3 && (
            <span className="flex size-11 items-center justify-center rounded-2xl border-2 border-surface bg-sage text-xs font-black">
              +{selectedCount - 3}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-black">
            {item?.name || (isReady ? '코디 준비 완료' : selectionLabel)}
          </p>
          <p className="mt-0.5 truncate text-xs text-muted">
            <span className="md:hidden">{canRecommend ? selectedSummary : unavailable}</span>
            <span className="hidden md:inline">{anchor ? selectionLabel : hint}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={onClear}
          className="flex size-9 shrink-0 items-center justify-center rounded-full border border-line text-muted hover:border-ink hover:text-ink"
          aria-label="선택한 옷 모두 해제"
        >
          <X size={16} />
        </button>
      </div>

      <div className={`mt-3 grid gap-2 max-[360px]:[&>button]:px-1 max-[360px]:[&>button]:text-xs ${anchor ? 'md:grid-cols-2' : 'grid-cols-2'}`}>
        <button
          type="button"
          onClick={onViewInLookbook}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-3 text-sm font-bold transition hover:border-ink"
        >
          <Search size={17} /> 코디북에서 보기
        </button>
        {anchor ? (
          <button
            type="button"
            disabled={!viewer}
            aria-haspopup="dialog"
            aria-expanded={Boolean(request)}
            onClick={() => viewer && setRequest({ owner: viewer.id, itemId: anchor.id })}
            className="ai-recommendation-button gap-1.5 rounded-xl px-2 py-3 text-sm disabled:opacity-50"
          >
            <Sparkles size={17} aria-hidden="true" /> 이 옷으로 추천
          </button>
        ) : (
          <button
            type="button"
            disabled={!isReady}
            onClick={onSendToLookbook}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-3 text-sm font-bold transition ${
              isReady
                ? 'bg-accent text-white shadow-lg shadow-ink/20 hover:bg-accent/90'
                : 'cursor-not-allowed bg-canvas text-muted'
            }`}
          >
            <Images size={17} />
            {isReady ? '코디 만들기' : '옷 더 고르기'}
          </button>
        )}
      </div>
      {request && request.itemId === anchor?.id && request.owner === viewer?.id && (
        <TodayOutfitRecommendationPopover
          date={today}
          initialChatItems={{ owner: request.owner, itemIds: [request.itemId] }}
          onClose={() => setRequest(undefined)}
        />
      )}
    </div>
  )
}
