import type { WardrobeItem } from '@closet/types'
import { isLookbookPhotoAccessory } from '@closet/types/outfit-items'
import { ClosetItemVisual } from '../../closet/components/ClosetItemVisual'

/** 룩북 구도에서 보이지 않는 소품을 생성 결과 아래에 실제 옷장 사진으로 보여 준다. */
export function LookbookPhotoAccessories({ items, compact = false }: { items: WardrobeItem[]; compact?: boolean }) {
  const accessories = items.filter(isLookbookPhotoAccessory)
  if (!accessories.length) return null
  if (compact) {
    const photos = accessories.filter(item => item.imageUrl)
    if (!photos.length) return null
    return (
      <ul aria-label="함께 착용할 소품" className="pointer-events-none absolute top-2 right-2 flex max-h-[70%] flex-col gap-1">
        {photos.map(item => (
          <li key={item.id} className="size-11 min-h-0 rounded-xl bg-surface/90 shadow-sm">
            <ClosetItemVisual item={item} compact />
          </li>
        ))}
      </ul>
    )
  }

  return (
    <section className="mt-3 shrink-0" aria-label="함께 착용할 소품">
      <div className="mb-1.5 flex items-center justify-between px-1">
        <h3 className="text-xs font-semibold">함께 착용할 소품</h3>
        <span className="text-[11px] text-muted">옷장 사진</span>
      </div>
      <ul className="grid grid-cols-2 gap-2">
        {accessories.map(item => (
          <li key={item.id} className="flex min-w-0 items-center rounded-xl bg-canvas pr-2 only:col-span-2">
            {item.imageUrl && (
              <span className="size-14 shrink-0">
                <ClosetItemVisual item={item} compact />
              </span>
            )}
            <div className="min-w-0 py-2 pl-1">
              <p className="truncate text-xs font-medium">{item.name}</p>
              <p className="truncate text-[11px] text-muted">{item.colorName}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
