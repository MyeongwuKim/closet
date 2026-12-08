import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, Ellipsis, Pencil, Thermometer, Trash2 } from 'lucide-react'
import type { OutfitWearSummary } from '../utils/outfitWearSummary'

interface Props {
  name: string
  description: string
  isEditing: boolean
  editorialRead?: boolean
  isSaving: boolean
  backLabel: string
  wearSummary?: OutfitWearSummary
  onBack: () => void
  onEdit?: () => void
  onEditInfo: () => void
  onDelete?: () => void
}

/** 저장 코디 보기에서는 수정과 더보기 메뉴를, 편집에서는 이름·스타일·계절을 여는 버튼을 표시한다. */
export function OutfitDetailHeader({ name, description, isEditing, editorialRead = false, isSaving, backLabel, wearSummary, onBack, onEdit, onEditInfo, onDelete }: Props) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const moreRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) setMenuOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [menuOpen])

  return <header className="relative z-20 shrink-0 border-b border-line bg-canvas/95 backdrop-blur">
    <div className="mx-auto flex min-h-16 max-w-3xl items-center gap-2 px-3 py-2 sm:min-h-18 sm:px-5">
      {!isEditing && (
        <button type="button" onClick={onBack} disabled={isSaving} className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-surface disabled:opacity-40" aria-label={backLabel} autoFocus>
          <ChevronLeft size={25} strokeWidth={2.2} />
        </button>
      )}
      <div className="min-w-0 flex-1">
        {editorialRead ? <span className="text-lg font-semibold tracking-tight">코디 상세</span> : <h1 className="truncate text-lg font-semibold tracking-tight">{isEditing ? '코디 편집' : name}</h1>}
        {!editorialRead && <p className="mt-0.5 truncate text-xs text-muted">{isEditing ? `${name} · ${description}` : description}</p>}
        {!editorialRead && wearSummary?.temperatureLabel && <p className="mt-1 flex items-center gap-1 text-xs text-muted" title={wearSummary.temperatureTitle}><Thermometer size={12} aria-hidden="true" />{wearSummary.temperatureLabel}</p>}
      </div>
      {isEditing ? (
        <button
          type="button"
          onClick={onEditInfo}
          disabled={isSaving}
          className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-line bg-surface px-3 text-xs font-semibold text-accent hover:bg-sage disabled:opacity-40"
        >
          코디 정보 수정
        </button>
      ) : (
        <div className="flex shrink-0 items-center gap-1">
          {editorialRead && onEdit ? <button type="button" onClick={onEdit} className="min-h-11 px-3 text-sm font-semibold" aria-label="코디 수정">수정</button> : onEdit && <button type="button" onClick={onEdit} className="flex size-11 items-center justify-center rounded-full text-muted transition hover:bg-surface hover:text-ink" aria-label="코디 수정" title="코디 수정">
            <Pencil size={18} aria-hidden="true" />
          </button>}
          {editorialRead && onDelete ? <div ref={menuRef} className="relative" onBlur={event => {
            if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false)
          }} onKeyDown={event => {
            if (event.key === 'Escape' && menuOpen) {
              event.stopPropagation()
              setMenuOpen(false)
              moreRef.current?.focus()
            }
          }}>
            <button ref={moreRef} type="button" onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen} aria-label="더보기" className="grid size-11 place-items-center rounded-full hover:bg-surface"><Ellipsis size={23} aria-hidden="true" /></button>
            {menuOpen && <div className="absolute right-0 top-full mt-1 min-w-40 rounded-xl border border-line bg-surface p-1 shadow-lg">
              <button type="button" onClick={() => { setMenuOpen(false); onDelete() }} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-medium text-danger hover:bg-canvas"><Trash2 size={16} aria-hidden="true" /> 코디북에서 삭제</button>
            </div>}
          </div> : onDelete && <button type="button" onClick={onDelete} className="flex size-11 items-center justify-center rounded-full text-muted transition hover:bg-sage hover:text-accent" aria-label="코디북에서 삭제" title="코디북에서 삭제">
            <Trash2 size={18} aria-hidden="true" />
          </button>}
        </div>
      )}
    </div>
  </header>
}
