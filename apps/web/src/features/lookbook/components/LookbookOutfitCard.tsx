import type { WardrobeItem } from '@closet/types'
import { Sparkles } from 'lucide-react'
import { formatSeasonLabels } from '../../../constants/seasons'
import { getOutfitStyleLabel } from '../../../constants/styleOptions'
import type { OutfitWearSummary } from '../hooks/useOutfitWearSummaries'
import type { LookbookViewMode, SavedOutfit } from '../types'
import { OutfitCardVisual } from './OutfitCardVisual'
import { OutfitWearStatus } from './OutfitWearStatus'
import { getSavedOutfitItems } from '../utils/savedOutfitItems'
import './LookbookArchive.css'

interface LookbookOutfitCardProps {
  outfit: SavedOutfit
  items: WardrobeItem[]
  wearSummary?: OutfitWearSummary
  onSelect: (outfitId: string) => void
  viewMode?: LookbookViewMode
  /** 현재 목록에서의 순서. 정렬·필터 결과의 표지 번호이며 저장된 코디 ID나 생성 순번은 아니다. */
  order?: number
  featured?: boolean
  /** 코디북의 원본 목록은 Masonry 표지, 다른 곳에서 보여주는 매칭 코디는 기존 격자 표지를 유지한다. */
  presentation?: 'default' | 'archive'
}

/** 저장한 코디를 룩북 표지로 표시한다. viewMode에 따라 착장 사진 또는 아이템 콜라주를 담고, 한 줄 제목과 스타일·착용 기록을 표시한다. 선택 시 부모에 코디 ID를 전달한다. */
export function LookbookOutfitCard({
  outfit,
  items,
  wearSummary,
  onSelect,
  viewMode = 'ai',
  order,
  featured = false,
  presentation = 'default',
}: LookbookOutfitCardProps) {
  const savedItems = getSavedOutfitItems(outfit, items)
  const hasArchivedItems = savedItems.some(item => item.archivedAt)
  const isArchive = presentation === 'archive'
  const hasPreview = viewMode === 'ai' && Boolean(outfit.previewImageUrl)
  const partCount = savedItems.length || outfit.layers.length
  // AI 착장과 여러 벌은 세로형, 한두 벌과 세 벌은 각각 실루엣을 살릴 넓이로 표시한다.
  const shape = hasPreview || partCount >= 4 ? 'portrait'
    : partCount === 3 ? 'three' : partCount === 2 ? 'pair' : 'single'
  const masthead = (
    <div className="lookbook-cover-masthead" aria-hidden="true">
      <span className="lookbook-cover-number">LOOK{order !== undefined && <span>{String(order).padStart(2, '0')}</span>}</span>
      <span className="truncate">{outfit.seasons.length > 0 ? formatSeasonLabels(outfit.seasons) : 'MY LOOKBOOK'}</span>
    </div>
  )
  return (
    <button
      data-catalog-item
      data-outfit-id={isArchive ? outfit.id : undefined}
      data-photo-shape={isArchive ? shape : undefined}
      data-featured={!isArchive && featured ? 'true' : undefined}
      type="button"
      onClick={() => onSelect(outfit.id)}
      className={`lookbook-cover-card group flex min-w-0 w-full flex-col text-left ${isArchive ? 'lookbook-archive-card' : 'h-full'}`}
      aria-label={`${outfit.name} 코디 상세 보기${hasArchivedItems ? ', 삭제된 옷 포함' : ''}`}
    >
      {!isArchive && masthead}
      <div className="lookbook-cover-visual relative aspect-[4/5] w-full shrink-0">
        <OutfitCardVisual
          outfit={outfit}
          items={items}
          viewMode={viewMode}
          catalog={isArchive}
          className="size-full"
        />
        {isArchive && masthead}
        {hasPreview && (
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 bg-surface/90 px-1.5 py-1 text-xs font-medium text-ink backdrop-blur">
            <Sparkles size={12} /> AI 룩북
          </span>
        )}
      </div>
      <div className="lookbook-cover-label flex min-w-0 w-full flex-1 flex-col">
        <h2 className="truncate text-sm font-semibold leading-5 tracking-[-.025em]" title={outfit.name}>{outfit.name}</h2>
        <div className="mt-1 flex min-w-0 items-center justify-between gap-2 overflow-hidden text-xs text-muted">
          <span className="truncate">
            {getOutfitStyleLabel(outfit.style)}
          </span>
          <span className="shrink-0">{outfit.layers.length}{isArchive ? '벌' : '개 아이템'}</span>
        </div>
        <OutfitWearStatus summary={wearSummary} compact />
      </div>
    </button>
  )
}
