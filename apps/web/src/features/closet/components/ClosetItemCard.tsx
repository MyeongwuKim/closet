import type { CSSProperties } from 'react'
import type { WardrobeItem } from '@closet/types'
import { Check, Plus } from 'lucide-react'
import { formatSeasonLabels } from '../../../constants/seasons'
import { closetCategoryLabels } from '../constants'
import { ClosetItemVisual } from './ClosetItemVisual'

interface ClosetItemCardProps {
  item: WardrobeItem
  isSelected: boolean
  onOpen: (trigger: HTMLButtonElement) => void
  onToggleSelection: () => void
}

/** 옷의 계절은 사진 모서리에, 브랜드·이름·세부 종류·색상은 캡션에 분리한다. 사진은 빠른 보기, 별도 선택 버튼은 코디에 넣을 옷 선택을 부모에 요청한다. */
export function ClosetItemCard({
  item,
  isSelected,
  onOpen,
  onToggleSelection,
}: ClosetItemCardProps) {
  return (
    <article
      data-catalog-item
      data-wardrobe-id={item.id}
      data-selected={isSelected}
      data-category={item.category ?? 'other'}
      style={{ '--garment-color': item.colorHex } as CSSProperties}
      className="collection-clipped-card closet-gallery-card group relative min-w-0 text-left"
    >
      <button
        type="button"
        onClick={onToggleSelection}
        className="group/selection absolute top-1 right-1 z-10 flex size-11 items-center justify-center"
        aria-label={`${item.name} ${isSelected ? '선택 해제' : '코디로 선택'}`}
        aria-pressed={isSelected}
      >
        <span className={`flex size-8 items-center justify-center rounded-full border transition-colors motion-safe:transition-transform motion-safe:group-active/selection:scale-90 ${isSelected ? 'border-accent bg-accent text-white' : 'border-line bg-surface text-muted group-hover/selection:border-accent group-hover/selection:text-accent'}`}>
          {isSelected ? <Check size={14} /> : <Plus size={14} />}
        </span>
      </button>

      <button
        type="button"
        onClick={(event) => onOpen(event.currentTarget)}
        className="block w-full text-left"
        aria-label={`${item.name} 옷 상세 보기`}
      >
        <span className="collection-photo block">
          {item.seasons.length > 0 && <span className="closet-card-season">{formatSeasonLabels(item.seasons)}</span>}
          <span className="archive-image wardrobe-image flex aspect-[4/5] items-center justify-center transition-colors">
            <ClosetItemVisual item={item} catalog />
          </span>
        </span>
        <span className="catalog-card-caption block">
          {item.brandName && <span className="closet-card-brand block truncate text-xs text-muted" title={item.brandName}>{item.brandName}</span>}
          <strong className="closet-card-name block text-sm font-semibold leading-5 tracking-[-.025em]" title={item.name}>
            {item.name}
          </strong>
          <span className="closet-card-meta">
            <span className="closet-card-kind">
              {item.classificationStatus === 'pending' ? 'AI 분류 대기' : item.subcategory ?? (item.category ? closetCategoryLabels[item.category] : '미분류')}
            </span>
            <span className="closet-card-color">
              <span className="size-2 shrink-0 rounded-full border border-ink/15" style={{ backgroundColor: item.colorHex }} aria-hidden="true" />
              <span>{item.colorDetailName ?? item.colorName}</span>
            </span>
          </span>
        </span>
      </button>
    </article>
  )
}
