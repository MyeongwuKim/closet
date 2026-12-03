import type { WardrobeItem } from '@closet/types'
import { PlanTodayEmptyIllustration } from './PlanTodayEmptyIllustration'
import { OutfitItemsBox } from '../../lookbook/components/OutfitItemsBox'
import { ArchivedWardrobeItemBadge } from '../../closet/components/ArchivedWardrobeItemBadge'
import { getPlanEntryItems } from '../utils/plannerItems'
import type { PlanEntry } from '../data/weeklyPlan'

/** 날짜에 저장된 한 착장 전체를 보여준다. 생성 표지가 없으면 실제 구성 옷의 콜라주를 표시한다. */
export function PlanOutfitStage({ entry, items, showEmptyLabel = false }: { entry: PlanEntry; items: WardrobeItem[]; showEmptyLabel?: boolean }) {
  const outfitItems = getPlanEntryItems(entry, items)
  if (entry.previewImageUrl) {
    return <div className="plan-gallery-outfit-image relative">
      <img src={entry.previewImageUrl} alt={entry.title || '저장한 코디'} decoding="async" />
      {outfitItems.some((item) => item.archivedAt) && <ArchivedWardrobeItemBadge label="삭제된 옷 포함" className="absolute top-2 left-2" />}
    </div>
  }
  if (entry.outfitId || entry.itemIds.length) {
    return <OutfitItemsBox outfitName={entry.title || '저장한 코디'} items={outfitItems} className="plan-gallery-outfit-pieces" />
  }
  return (
    <div className="plan-gallery-empty-visual">
      <PlanTodayEmptyIllustration />
      {showEmptyLabel && <span>코디 미정</span>}
    </div>
  )
}
