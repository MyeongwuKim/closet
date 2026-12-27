import type { WardrobeItem } from '@closet/types'
import { Shirt } from 'lucide-react'
import { ClosetItemVisual } from '../../closet/components/ClosetItemVisual'
import { ArchivedWardrobeItemBadge } from '../../closet/components/ArchivedWardrobeItemBadge'

interface PlanOutfitThumbnailsProps {
  items: WardrobeItem[]
}

export function PlanOutfitThumbnails({ items }: PlanOutfitThumbnailsProps) {
  const slots = items.length ? items.slice(0, 4) : [null]

  return (
    <span
      className="plan-week-thumbnails"
      data-empty={!items.length || undefined}
      data-count={slots.length}
      aria-label={items.length ? items.map(({ name }) => name).join(', ') : '옷 사진 없음'}
    >
      {slots.map((item, index) => (
        <span
          className={`plan-week-photo relative flex min-w-0 items-center justify-center overflow-hidden ${
            item
              ? '[&>img]:p-0.5 [&>svg]:size-3/4'
              : 'plan-week-photo-empty text-muted'
          }`}
          key={item?.id ?? `empty-${index}`}
          title={item ? `${item.name}${item.archivedAt ? ' · 삭제된 옷' : ''}` : undefined}
        >
          {item ? <ClosetItemVisual item={item} compact /> : <Shirt size={15} aria-hidden="true" />}
          {item?.archivedAt && <ArchivedWardrobeItemBadge compact className="absolute inset-x-0 bottom-0 rounded-t-none" />}
        </span>
      ))}
      {items.length > slots.length && (
        <span className="plan-week-more-items" aria-hidden="true">+{items.length - slots.length}</span>
      )}
    </span>
  )
}
