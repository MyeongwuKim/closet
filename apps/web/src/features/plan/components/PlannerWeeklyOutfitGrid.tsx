import { Info } from 'lucide-react'
import type { WardrobeItem } from '@closet/types'
import { OutfitCardVisual } from '../../lookbook/components/OutfitCardVisual'
import type { SavedOutfit } from '../../lookbook/types'

interface Props {
  outfits: SavedOutfit[]
  items: WardrobeItem[]
  selectedId?: string
  canAssign: boolean
  disabled: boolean
  onAssign: (outfit: SavedOutfit) => void
  onOpenComposition: (outfit: SavedOutfit) => void
}

/** 코디북 후보를 같은 크기의 썸네일로 표시한다. 사진과 구성 버튼을 분리해 정보 확인만으로는 초안이 바뀌지 않는다. */
export function PlannerWeeklyOutfitGrid({ outfits, items, selectedId, canAssign, disabled, onAssign, onOpenComposition }: Props) {
  return <div className="planner-week-outfit-grid" role="group" aria-label="배정할 코디 목록">
    {outfits.map(outfit => <div key={outfit.id} className="planner-week-outfit-tile" data-selected={outfit.id === selectedId}>
      <button type="button" className="planner-week-outfit-pick" disabled={!canAssign || disabled}
        onClick={() => onAssign(outfit)} aria-label={`${outfit.name} 담기`} title={outfit.name}>
        <div className="planner-week-outfit-thumb" aria-hidden="true"><OutfitCardVisual outfit={outfit} items={items} catalog /></div>
        <strong>{outfit.name}</strong>
      </button>
      <button type="button" className="planner-week-outfit-info" disabled={disabled}
        onClick={() => onOpenComposition(outfit)} aria-label={`${outfit.name} 구성 보기`} title="구성 보기">
        <span><Info size={16} aria-hidden="true" /></span>
      </button>
    </div>)}
  </div>
}
