import type { WardrobeItem } from '@closet/types'
import type { OutfitWardrobeItem } from '../types'
import {
  applyOutfitLayerSlot, getOutfitLayerSlot, getOutfitSelectionCapacity, getOutfitSlotId,
  getRecommendedTargetCategory, outfitSelectionOrder, type OutfitSelectionCategory,
} from './outfitSelection'

/** 빈 보드는 전체 옷을 보여준다. 이후에는 다음 칸을 제안하되 사용자가 지정한 칸과 교체 대상이 우선한다. */
export function studioSelection(items: WardrobeItem[], selected: OutfitWardrobeItem[], target: OutfitSelectionCategory | null, replaceId: string | null) {
  const main = selected.filter(item => !item.isBaseLayer)
  const selectedIds = new Set(selected.map(item => item.id))
  const available = items.filter(item => !item.archivedAt && item.classificationStatus === 'classified' && item.category && !selectedIds.has(item.id))
  const hasBottom = main.some(item => item.category === 'bottom')
  const hasDress = main.some(item => item.category === 'dress')
  const inSlot = (category: OutfitSelectionCategory) => main.filter(item => getOutfitSlotId(item) === getOutfitSlotId(category))
  const options = outfitSelectionOrder.filter(category => {
    if ((hasDress && category === 'bottom') || (hasBottom && category === 'dress')) return false
    return inSlot(category).length < getOutfitSelectionCapacity(category, selected)
  })
  const category = target ?? (main.length ? getRecommendedTargetCategory(main, options) : null)
  const current = category ? inSlot(category) : []
  const full = category && current.length >= getOutfitSelectionCapacity(category, selected)
  const replacing = current.find(item => item.id === replaceId) ?? (full && current.length === 1 ? current[0] : null)
  const chooseReplacement = Boolean(full && current.length > 1 && !replacing)
  const candidates = available.filter(item => {
    const slot = getOutfitSlotId(item)
    if (!slot || (item.category === 'dress' && hasBottom) || (slot === 'bottom' && hasDress)) return false
    if (!category) return options.includes(slot)
    return (options.includes(category) || current.length > 0) &&
      (slot === getOutfitSlotId(category) || getOutfitLayerSlot(item, category))
  })
  // 원피스와 상의는 같은 칸을 쓰지만 추천 API에서는 서로 다른 대상으로 취급한다.
  const recommendationCategory = category && getOutfitSlotId(category) === 'top'
    ? !candidates.some(item => item.category === 'top') && candidates.some(item => item.category === 'dress') ? 'dress' : 'top'
    : category

  function pick(id: string) {
    const item = candidates.find(candidate => candidate.id === id)
    if (!item || chooseReplacement) return null
    const next = applyOutfitLayerSlot(item, getOutfitLayerSlot(item, category))
    return replacing ? selected.map(prev => prev.id === replacing.id ? next : prev) : [...selected, next]
  }
  return { category, recommendationCategory, current, replacing, chooseReplacement, candidates, pick, hasBottom }
}
