import type { WardrobeItem } from '@closet/types'
import { ChevronRight, Plus } from 'lucide-react'
import { ClothingCategoryIcon } from '../../../components/ClothingCategoryIcon'
import { getOutfitStyleLabel } from '../../../constants/styleOptions'
import { OutfitItemsPreview } from '../../lookbook/components/OutfitItemsPreview'
import type { SavedOutfit } from '../../lookbook/types'
import { getSavedOutfitItems } from '../../lookbook/utils/savedOutfitItems'

interface MatchedOutfitsRailProps {
  className?: string
  items: WardrobeItem[]
  outfits: SavedOutfit[]
  isLoading?: boolean
  onOutfitClick: (outfit: SavedOutfit) => void
  onViewAll: () => void
}

const railClassName = 'scrollbar-hidden mt-2 grid auto-cols-[48%] grid-flow-col gap-3 overflow-x-auto pb-2 sm:auto-cols-[180px]'

/** 옷 상세 아래에 해당 옷의 코디를 표시한다. 조회 중과 빈 상태는 같은 높이의 안내를 사용하며 카드 선택·전체보기는 부모에 맡긴다. */
export function MatchedOutfitsRail({
  className = '',
  items,
  outfits,
  isLoading = false,
  onOutfitClick,
  onViewAll,
}: MatchedOutfitsRailProps) {
  const showOutfits = !isLoading && outfits.length > 0

  return (
    <section className={`min-w-0 text-ink ${className}`} aria-labelledby="matched-outfits-title">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2
            id="matched-outfits-title"
            className="text-base font-bold tracking-tight"
          >
            이 아이템이 포함된 코디
          </h2>
          <p className="mt-1 text-xs text-muted">코디북에 저장한 최근 조합</p>
        </div>
        {showOutfits && (
          <button
            type="button"
            onClick={onViewAll}
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 px-2 text-xs font-semibold text-accent hover:text-ink"
          >
            전체보기 <ChevronRight size={14} />
          </button>
        )}
      </div>

      {showOutfits ? (
        <div className={railClassName}>
          {outfits.map((outfit) => (
            <button
              type="button"
              onClick={() => onOutfitClick(outfit)}
              className="group min-w-0 overflow-hidden rounded-xl text-left focus-visible:outline-2 focus-visible:outline-accent"
              aria-label={`${outfit.name} 코디 상세 보기`}
              key={outfit.id}
            >
              <OutfitItemsPreview
                items={getSavedOutfitItems(outfit, items)}
                layers={outfit.layers}
                showArchivedStatus
                className="aspect-[4/3] w-full overflow-hidden rounded-xl bg-[var(--studio-photo)]!"
              />
              <span className="block px-1 pt-1 pb-1">
                <span className="text-[11px] font-medium text-muted">
                  {getOutfitStyleLabel(outfit.style)}
                </span>
                <strong className="mt-0.5 block truncate text-sm font-semibold">
                  {outfit.name}
                </strong>
                <span className="mt-1 block text-xs text-muted">
                  {outfit.layers.length}개 아이템 ·{' '}
                  {new Intl.DateTimeFormat('ko-KR', {
                    month: 'long',
                    day: 'numeric',
                  }).format(new Date(outfit.createdAt))}
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div
          className="mt-3 flex flex-col items-center rounded-2xl bg-surface/60 px-3 py-4 text-center"
          role={isLoading ? 'status' : undefined}
          aria-label={isLoading ? '저장한 코디를 불러오는 중' : undefined}
        >
          <div className="flex h-7 items-center justify-center gap-1.5 text-accent" aria-hidden="true">
            {isLoading ? (
              <div className="flex gap-1.5 motion-safe:animate-pulse">
                {['top', 'bottom'].map((category) => (
                  <span key={category} className="grid size-7 place-items-center rounded-lg border border-line bg-accent/10">
                    <ClothingCategoryIcon category={category} size={16} strokeWidth={1.5} />
                  </span>
                ))}
              </div>
            ) : (
              <>
                <ClothingCategoryIcon category="top" size={28} strokeWidth={1.4} />
                <Plus size={10} strokeWidth={1.5} />
                <ClothingCategoryIcon category="bottom" size={28} strokeWidth={1.4} />
              </>
            )}
          </div>
          {isLoading ? (
            <p className="mt-2 text-xs font-medium text-muted">저장한 코디를 불러오는 중이에요</p>
          ) : (
            <h3 className="mt-2 text-xs font-medium text-muted">아직 매칭한 코디가 없어요</h3>
          )}
        </div>
      )}
    </section>
  )
}
