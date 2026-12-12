import { useId, useLayoutEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { OutfitCompositionItems } from '../../lookbook/components/SavedOutfitReadView'
import type { OutfitWardrobeItem } from '../../lookbook/types'

interface Props {
  name: string
  items: OutfitWardrobeItem[]
  dayLabel?: string
  onAssign?: () => void
  onOpenDetail: () => void
  onClose: () => void
}

/** 코디 구성 목록을 바로 확인한다. 배정 버튼을 누른 경우에만 부모의 날짜 초안을 변경한다. */
export function PlannerOutfitCompositionSheet({ name, items, dayLabel, onAssign, onOpenDetail, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return <dialog ref={dialogRef} aria-labelledby={titleId} aria-modal="true"
    onKeyDown={event => { if (event.key === 'Escape') event.stopPropagation() }}
    onCancel={event => { event.preventDefault(); onClose() }}
    onClick={event => { if (event.target === event.currentTarget) onClose() }}
    className="planner-week-composition-dialog bg-transparent text-ink backdrop:bg-ink/45">
    <div className="planner-week-composition-panel">
      <header className="flex shrink-0 items-start justify-between gap-3 px-4 pt-4 pb-2 sm:px-5">
        <div className="min-w-0">
          <h2 id={titleId} className="break-words text-lg font-semibold tracking-tight">{name}</h2>
          <p className="mt-1 text-xs text-muted">코디 구성 · {items.length}벌</p>
        </div>
        <button type="button" onClick={onClose} autoFocus aria-label="코디 구성 닫기" className="grid size-11 shrink-0 place-items-center rounded-full border border-line"><X size={20} aria-hidden="true" /></button>
      </header>
      <section className="min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5" aria-label="코디 구성">
        <OutfitCompositionItems items={items} />
      </section>
      <footer className="flex shrink-0 items-center gap-3 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-5">
        <button type="button" onClick={onOpenDetail} className="min-h-11 rounded-lg px-2 text-sm font-semibold text-accent">전체 상세</button>
        {onAssign && <button type="button" onClick={onAssign} className="min-h-11 flex-1 rounded-xl bg-accent px-3 text-sm font-bold text-white">{dayLabel}요일에 담기</button>}
      </footer>
    </div>
  </dialog>
}
