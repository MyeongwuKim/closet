import { ChevronRight, Pencil, Trash2 } from 'lucide-react'
import type { ClassificationCandidate } from '../../../stores/useUiStore'
import { seasonLabels } from '../../../constants/seasons'
import { validateWardrobeRegistrationDraft, type WardrobeRegistrationDraft } from '../utils/wardrobeRegistration'

interface Props {
  candidate: ClassificationCandidate
  draft: WardrobeRegistrationDraft
  selected: boolean
  disabled: boolean
  error?: string
  onChange: (draft: WardrobeRegistrationDraft) => void
  onToggle: () => void
  onEdit: () => void
  onRemove: () => void
}

/** 묶음 등록의 한 벌을 표시한다. 이름은 목록에서 고치고 분류·유사도·상세 속성은 기존 확인 폼에서 수정한다. */
export function WardrobeRegistrationItem({ candidate, draft, selected, disabled, error, onChange, onToggle, onEdit, onRemove }: Props) {
  // 계절을 고르기 전에는 목록과 하단 안내에서 미선택 상태를 보여주고, 이후에는 각 옷의 누락 정보를 표시한다.
  const validation = selected && draft.seasons.length > 0 ? validateWardrobeRegistrationDraft(draft) : null
  const seasons = draft.seasons.map((season) => seasonLabels[season]).join(' · ')
  return <article aria-label={`${candidate.originalFilename ?? candidate.itemName} 등록 정보`} className="border-b border-line py-2 last:border-b-0">
    <div className="flex items-center gap-3 sm:gap-4">
      <label className="relative size-20 shrink-0 cursor-pointer rounded-xl bg-[#edeae3] min-[370px]:size-24">
        <img src={candidate.imageUrl} alt={draft.name} className={`size-full rounded-xl object-contain p-1 ${!selected ? 'opacity-50' : ''}`} />
        <input type="checkbox" checked={selected} disabled={disabled} onChange={onToggle} aria-label={`${draft.name} 저장 선택`} className="absolute top-1 left-1 size-5 cursor-pointer accent-accent" />
      </label>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">아이템 이름</span>
            <input value={draft.name} onChange={(event) => onChange({ ...draft, name: event.target.value })} disabled={disabled} maxLength={40} placeholder="아이템 이름"
              className="h-11 w-full min-w-0 truncate rounded-lg pr-6 font-bold tracking-tight text-ink focus:bg-surface focus:outline-accent" />
            <Pencil size={14} aria-hidden="true" className="pointer-events-none absolute top-1/2 right-1 -translate-y-1/2 text-muted" />
          </label>
          <button type="button" onClick={onRemove} disabled={disabled} aria-label={`${draft.name} 등록 제외`} className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-danger"><Trash2 size={16} /></button>
        </div>
        <p className="truncate text-xs leading-5 text-muted">{draft.subcategory || '종류 확인 필요'} · {draft.colorName || '색상 확인 필요'}</p>
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <p className="text-xs font-medium text-brand-secondary-ink">{seasons || '계절 미선택'}</p>
          <button type="button" onClick={onEdit} disabled={disabled} className="inline-flex min-h-11 items-center gap-0.5 text-xs font-semibold text-accent">
            정보 수정 · 비교 <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
    {error ? <p role="alert" className="mt-1 break-words text-sm text-danger">{error}</p>
      : validation && <p className="mt-1 text-xs text-danger">{validation}</p>}
  </article>
}
