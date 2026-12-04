import type { WardrobeItem } from '@closet/types'
import { CatalogMasonryGrid } from '../../../components/CatalogMasonryGrid'
import type { OutfitWearSummary } from '../hooks/useOutfitWearSummaries'
import type { LookbookViewMode, SavedOutfit } from '../types'
import { LookbookOutfitCard } from './LookbookOutfitCard'
import './LookbookArchive.css'

interface LookbookArchiveGridProps {
  outfits: SavedOutfit[]
  items: WardrobeItem[]
  viewMode: LookbookViewMode
  wearSummaries: Map<string, OutfitWearSummary>
  onSelect: (id: string) => void
  resultKey: string
  seasonKey: string
  isPending: boolean
}

/** 정렬된 코디의 표지를 사진 비율과 실제 캡션 높이에 맞춰 Masonry 열에 배치한다. */
export function LookbookArchiveGrid({
  outfits, items, viewMode, wearSummaries, onSelect, resultKey, seasonKey, isPending,
}: LookbookArchiveGridProps) {
  return (
    <CatalogMasonryGrid
      className="lookbook-archive-grid"
      itemIdAttribute="data-outfit-id"
      resultKey={resultKey}
      seasonKey={seasonKey}
      isPending={isPending}
    >
      {outfits.map((outfit, index) => (
        <LookbookOutfitCard
          key={outfit.id}
          outfit={outfit}
          items={items}
          viewMode={viewMode}
          order={index + 1}
          presentation="archive"
          wearSummary={wearSummaries.get(outfit.id)}
          onSelect={onSelect}
        />
      ))}
    </CatalogMasonryGrid>
  )
}
