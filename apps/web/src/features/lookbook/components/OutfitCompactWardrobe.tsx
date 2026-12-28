import { useState } from 'react'
import type { WardrobeItem } from '@closet/types'
import { ChevronUp, Plus, Search, X } from 'lucide-react'
import { ClosetItemVisual } from '../../closet/components/ClosetItemVisual'
import { wardrobeItemMatchesSearch } from '../../closet/utils/wardrobeTags'
import { getOutfitSelectionCategory, outfitSelectionLabels, outfitSelectionOrder, type OutfitSelectionCategory } from '../utils/outfitSelection'
import './OutfitCompactWardrobe.css'

interface OutfitCompactWardrobeProps {
  items: WardrobeItem[]
  selectedCount?: number
  onPick: (item: WardrobeItem) => void
  onExpand: (category: OutfitSelectionCategory | null) => void
}

/** 보드에서 바로 검색해 담을 수 있다. 검색은 미리보기 개수를 제한하기 전에 전체 후보에 적용한다. */
export function OutfitCompactWardrobe({ items, selectedCount, onPick, onExpand }: OutfitCompactWardrobeProps) {
  const [query, setQuery] = useState<string | null>(null)
  const [category, setCategory] = useState<OutfitSelectionCategory | null>(null)
  const categories = outfitSelectionOrder.filter((value) => items.some((item) => getOutfitSelectionCategory(item) === value))
  const activeCategory = category && categories.includes(category) ? category : null
  const visibleItems = items.filter((item) =>
    (!activeCategory || getOutfitSelectionCategory(item) === activeCategory) &&
    (!query || wardrobeItemMatchesSearch(item, query)),
  )

  return (
    <section className="outfit-compact-wardrobe" aria-label="옷장 빠른 선택">
      <div className="outfit-compact-wardrobe__header">
        {query === null ? <>
          <strong className="mr-auto">내 옷장{selectedCount !== undefined && <small>{selectedCount}개 담김</small>}</strong>
          <button type="button" aria-label="옷장 빠른 검색" onClick={() => setQuery('')} className="grid size-11 place-items-center text-accent">
            <Search size={18} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => onExpand(activeCategory)} className="outfit-compact-wardrobe__expand">옷장 펼치기 <ChevronUp size={16} aria-hidden="true" /></button>
        </> : (
          <div className="catalog-search-field my-0! h-11! min-w-0 flex-1">
            <Search size={17} className="shrink-0 text-accent" aria-hidden="true" />
            <input type="search" autoFocus aria-label="빠른 선택 검색어" placeholder="이름·브랜드·색상·태그" value={query}
              className="text-base! focus-visible:outline-hidden!" onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Escape') return
                event.stopPropagation()
                if (event.nativeEvent.isComposing) return
                event.preventDefault()
                setQuery(query ? '' : null)
              }} />
            <button type="button" aria-label="빠른 검색 닫기" onClick={() => setQuery(null)} className="grid size-10 shrink-0 place-items-center text-muted">
              <X size={17} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      <div className="outfit-compact-wardrobe__categories" aria-label="옷 종류">
        {[null, ...categories].map((value) => (
          <button key={value ?? 'all'} type="button" aria-pressed={activeCategory === value} onClick={() => setCategory(value === activeCategory ? null : value)}>
            {value ? outfitSelectionLabels[value] : '전체'}
          </button>
        ))}
      </div>
      <div className="outfit-compact-wardrobe__rail">
        {(query?.trim() ? visibleItems : visibleItems.slice(0, 12)).map((item) => (
          <button type="button" key={item.id} onClick={() => {
            setQuery(null)
            setCategory(null)
            onPick(item)
          }} className="outfit-compact-wardrobe__item" aria-label={`${item.name} 빠르게 담기`}>
            <span className="outfit-compact-wardrobe__photo"><ClosetItemVisual item={item} compact /><span className="outfit-compact-wardrobe__plus"><Plus size={12} aria-hidden="true" /></span></span>
            <strong>{item.name}</strong>
          </button>
        ))}
        {!query?.trim() && visibleItems.length > 12 && <button type="button" className="outfit-compact-wardrobe__more" onClick={() => onExpand(activeCategory)}>전체 {visibleItems.length}개 보기</button>}
        {!visibleItems.length && <p>{query?.trim() ? '검색에 맞는 옷이 없어요.' : '더 고르려면 착장 보드의 칸을 눌러주세요.'}</p>}
      </div>
    </section>
  )
}
