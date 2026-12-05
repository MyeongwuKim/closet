import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, Ellipsis, Trash2 } from 'lucide-react'

interface ClosetDetailHeaderProps {
  backLabel?: string
  onBack: () => void
  onEdit: () => void
  onDelete: () => void
}

/** 옷 상세의 수정은 바로 제공하고, 삭제는 추가 행동 메뉴에 둔다. */
export function ClosetDetailHeader({
  backLabel = '내 옷장으로 돌아가기',
  onBack,
  onEdit,
  onDelete,
}: ClosetDetailHeaderProps) {
  const [open, setOpen] = useState(false)
  const actionsRef = useRef<HTMLDivElement>(null)
  const moreRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !actionsRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open])

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-canvas/95 text-ink backdrop-blur">
      <div className="mx-auto flex min-h-16 max-w-5xl items-center gap-2 px-3 py-2 sm:px-6">
        <button type="button" onClick={onBack} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-surface" aria-label={backLabel}>
          <ChevronLeft size={24} />
        </button>
        <span className="flex-1 text-lg font-semibold tracking-tight">옷 상세</span>
        <button type="button" onClick={onEdit} className="min-h-11 px-3 text-sm font-semibold" aria-label="옷 정보 수정">수정</button>
        <div ref={actionsRef} className="relative" onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
        }} onKeyDown={(event) => {
          if (event.key === 'Escape' && open) {
            event.stopPropagation()
            setOpen(false)
            moreRef.current?.focus()
          }
        }}>
          <button ref={moreRef} type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="더보기" className="grid size-11 place-items-center rounded-full hover:bg-surface">
            <Ellipsis size={23} />
          </button>
          {open && <div className="absolute right-0 top-full mt-1 min-w-40 rounded-xl border border-line bg-surface p-1 shadow-lg">
            <button type="button" onClick={() => { setOpen(false); onDelete() }} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-medium text-danger hover:bg-canvas">
              <Trash2 size={16} /> 옷장에서 삭제
            </button>
          </div>}
        </div>
      </div>
    </header>
  )
}
