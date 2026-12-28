import { useState } from 'react'
import type { WardrobeItem } from '@closet/types'
import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { StudioWardrobe } from './StudioWardrobe'

/** 이너도 공통 옷장에서 고른다. 순서는 완료 시점에만 코디 초안에 반영한다. */
export function OutfitWardrobePicker({ items, selectedItems, maxSelections, onClose, onConfirm }: {
  items: WardrobeItem[]
  selectedItems: WardrobeItem[]
  maxSelections: number
  onClose: () => void
  onConfirm: (ids: string[]) => void
}) {
  const [selectedIds, setSelectedIds] = useState(() => selectedItems.map(item => item.id))
  const candidates = items.filter(item => !item.archivedAt && item.classificationStatus === 'classified' && item.category === 'top')
  const byId = new Map([...selectedItems, ...candidates].map(item => [item.id, item]))
  const ordered = selectedIds.flatMap(id => byId.get(id) ?? [])
  const toggleItem = (id: string) => setSelectedIds(ids => ids.includes(id)
    ? ids.filter(value => value !== id) : ids.length < maxSelections ? [...ids, id] : ids)

  /** 위쪽에 있는 옷을 몸에 더 가까운 레이어로 저장한다. */
  const moveSelectedItem = (index: number, offset: number) => {
    const nextIndex = index + offset
    if (nextIndex < 0 || nextIndex >= selectedIds.length) return
    const next = [...selectedIds]
    const [itemId] = next.splice(index, 1)
    next.splice(nextIndex, 0, itemId)
    setSelectedIds(next)
  }

  return <StudioWardrobe title="받쳐 입는 옷" items={candidates} selectedItems={ordered}
    expanded onExpandedChange={value => { if (!value) onClose() }} onPick={item => toggleItem(item.id)}
    selectedIds={selectedIds} disabledIds={selectedIds.length >= maxSelections ? candidates.filter(item => !selectedIds.includes(item.id)).map(item => item.id) : []}
    footer={(
      <footer className="shrink-0 border-t border-line bg-surface px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(27,27,24,0.06)]">
        {selectedIds.length > 0 && (
          <section aria-label="받쳐 입는 순서" className="mx-auto mb-2 max-w-3xl">
            <p className="text-xs font-semibold">몸에 가까운 순서</p>
            <ol className="max-h-36 overflow-y-auto">
              {selectedIds.map((id, index) => {
                const name = byId.get(id)?.name
                return (
                  <li key={id} className="flex items-center border-b border-line text-xs">
                    <span className="min-w-0 flex-1 truncate">{name}</span>
                    <button type="button" aria-label={`${name} 안쪽으로 이동`} disabled={index === 0} onClick={() => moveSelectedItem(index, -1)} className="grid size-11 shrink-0 place-items-center text-accent disabled:opacity-30">
                      <ArrowUp size={15} aria-hidden="true" />
                    </button>
                    <button type="button" aria-label={`${name} 바깥쪽으로 이동`} disabled={index === selectedIds.length - 1} onClick={() => moveSelectedItem(index, 1)} className="grid size-11 shrink-0 place-items-center text-accent disabled:opacity-30">
                      <ArrowDown size={15} aria-hidden="true" />
                    </button>
                    <button type="button" aria-label={`${name} 선택 해제`} onClick={() => toggleItem(id)} className="grid size-11 shrink-0 place-items-center text-muted">
                      <X size={15} aria-hidden="true" />
                    </button>
                  </li>
                )
              })}
            </ol>
          </section>
        )}
        <button
          type="button"
          onClick={() => onConfirm(selectedIds)}
          className="mx-auto flex w-full max-w-3xl items-center justify-center rounded-xl bg-accent px-4 py-3.5 text-sm font-bold text-white"
        >
          {selectedIds.length > 0
            ? `${selectedIds.length}개 선택 완료`
            : '선택 없이 완료'}
        </button>
      </footer>
    )} />
}
