import { useState } from 'react'
import type { WardrobeItem } from '@closet/types'
import { ChevronUp, Plus } from 'lucide-react'
import { ClosetItemVisual } from '../../closet/components/ClosetItemVisual'
import { getOutfitSelectionCategory, outfitSelectionLabels, outfitSelectionOrder, type OutfitSelectionCategory } from '../utils/outfitSelection'
import './OutfitCompactWardrobe.css'

interface OutfitCompactWardrobeProps {
  items: WardrobeItem[]
  selectedCount: number
  onPick: (item: WardrobeItem) => void
  onExpand: (category: OutfitSelectionCategory | null) => void
}

/** 보드를 벗어나지 않고 옷장의 후보를 훑거나 전체 필터 목록을 열 수 있는 공용 빠른 선택 영역이다. */
export function OutfitCompactWardrobe({ items, selectedCount, onPick, onExpand }: OutfitCompactWardrobeProps) {
  const [category, setCategory] = useState<OutfitSelectionCategory | null>(null)
  const categories = outfitSelectionOrder.filter((value) => items.some((item) => getOutfitSelectionCategory(item) === value))
  const activeCategory = category && categories.includes(category) ? category : null
  const visibleItems = items.filter((item) => !activeCategory || getOutfitSelectionCategory(item) === activeCategory)

  return (
    <section className="outfit-compact-wardrobe" aria-label="옷장 빠른 선택">
      <div className="outfit-compact-wardrobe__header">
        <div><span>MY CLOSET</span><strong>내 옷장 <small>{selectedCount}개 담김</small></strong></div>
        <button type="button" onClick={() => onExpand(activeCategory)} className="outfit-compact-wardrobe__expand">옷장 펼치기 <ChevronUp size={16} aria-hidden="true" /></button>
      </div>
      <div className="outfit-compact-wardrobe__categories" aria-label="옷 종류">
        {[null, ...categories].map((value) => (
          <button key={value ?? 'all'} type="button" aria-pressed={activeCategory === value} onClick={() => setCategory(value)}>
            {value ? outfitSelectionLabels[value] : '전체'}
          </button>
        ))}
      </div>
      <div className="outfit-compact-wardrobe__rail">
        {visibleItems.slice(0, 12).map((item) => (
          <button type="button" key={item.id} onClick={() => onPick(item)} className="outfit-compact-wardrobe__item" aria-label={`${item.name} 빠르게 담기`}>
            <span className="outfit-compact-wardrobe__photo"><ClosetItemVisual item={item} compact /><span className="outfit-compact-wardrobe__plus"><Plus size={12} aria-hidden="true" /></span></span>
            <strong>{item.name}</strong>
          </button>
        ))}
        {visibleItems.length > 12 && <button type="button" className="outfit-compact-wardrobe__more" onClick={() => onExpand(activeCategory)}>전체 {visibleItems.length}개 보기</button>}
        {!visibleItems.length && <p>더 고르려면 착장 보드의 칸을 눌러주세요.</p>}
      </div>
    </section>
  )
}
