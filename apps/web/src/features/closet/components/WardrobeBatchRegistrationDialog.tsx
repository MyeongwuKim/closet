import { lockRegistrationScroll } from '../utils/registrationScrollLock'
import { useEffect, useRef, useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import type { WardrobeItem } from '@closet/types'
import { ClassificationConfirmModal } from '../../../components/ClassificationConfirmModal'
import { ConfirmDialog } from '../../../components/ConfirmDialog'
import { RegistrationSeasonSelect } from './RegistrationSeasonSelect'
import { useUiStore, type ClassificationCandidate } from '../../../stores/useUiStore'
import { useWardrobeImageAnalysis } from '../hooks/useWardrobeImageAnalysis'
import { useWardrobeRegistration } from '../hooks/useWardrobeRegistration'
import type { WardrobeComparisonCatalog } from './SimilarWardrobeItems'
import { WardrobeRegistrationItem } from './WardrobeRegistrationItem'
import { trapDialogFocus } from '../../../lib/dialogFocus'

interface Props {
  candidates: ClassificationCandidate[]
  wardrobeItems: WardrobeItem[]
  wardrobeComparison: WardrobeComparisonCatalog
}

/** 여러 사진의 확인을 한 목록으로 묶고, 상세 편집은 기존 분석 확인 폼에 맡긴다. */
export function WardrobeBatchRegistrationDialog({ candidates, wardrobeItems, wardrobeComparison }: Props) {
  const registration = useWardrobeRegistration(candidates)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [confirmClose, setConfirmClose] = useState(false)
  const analyzingCount = useWardrobeImageAnalysis((state) => state.analyzingCount)
  const editing = registration.rows.find((row) => row.candidate.itemId === editingId)
  const allSelected = registration.selectedCount === registration.rows.length
  const missingSeasons = registration.rows.filter((row) => row.selected && !row.draft.seasons.length).length
  const closeRef = useRef(() => {})
  const dialog = useRef<HTMLElement>(null)
  const confirmation = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!confirmClose) return
    const previous = document.activeElement as HTMLElement | null
    confirmation.current?.querySelector<HTMLButtonElement>('button')?.focus()
    return () => { if (previous?.isConnected) previous.focus() }
  }, [confirmClose])
  useEffect(() => { closeRef.current = () => { if (!registration.saving && !editing) setConfirmClose((value) => !value) } })
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const unlockScroll = lockRegistrationScroll()
    dialog.current?.querySelector<HTMLButtonElement>('button')?.focus()
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') closeRef.current() }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey); unlockScroll(); if (previous?.isConnected) previous.focus() }
  }, [])

  // 현재 보이는 옷만 전환하고, 선택을 해제한 옷의 계절과 편집값은 개별 선택 때처럼 유지한다.
  const toggleAll = () => {
    for (const row of registration.rows) {
      if (row.selected === allSelected) registration.actions.toggle(row.candidate.itemId)
    }
  }

  return <>
    <section ref={dialog} role="dialog" aria-modal="true" aria-label="옷 여러 벌 등록" aria-hidden={Boolean(editing || confirmClose)} inert={Boolean(editing || confirmClose)}
      onKeyDown={(event) => trapDialogFocus(event, dialog.current)}
      className="fixed inset-0 z-[80] flex h-dvh flex-col bg-canvas text-ink">
      <header className="shrink-0 border-b border-line pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex min-h-14 w-full max-w-xl items-center gap-1 pr-5 pl-2">
          <button type="button" aria-label="옷 추가 취소" disabled={registration.saving} onClick={() => setConfirmClose(true)} className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-surface disabled:opacity-40"><ChevronLeft size={22} /></button>
          <h2 className="text-lg font-bold tracking-tight">옷 여러 벌 등록</h2>
          {analyzingCount > 0 && <span role="status" className="ml-auto text-xs text-muted">{analyzingCount}장 분석 중</span>}
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto w-full max-w-xl px-4 pt-4 pb-2 min-[370px]:px-5">
          <fieldset disabled={registration.saving || !registration.selectedCount} className="min-w-0 border-b border-line pb-3 disabled:opacity-50">
            <legend className="mb-2 w-full font-bold tracking-tight">
              선택한 옷의 계절
              <span aria-hidden="true" className="float-right pt-1 text-xs font-normal text-muted">한 번에 적용</span>
            </legend>
            <RegistrationSeasonSelect value={registration.commonSeasons} onChange={registration.actions.applySeasons} />
          </fieldset>
          <div className="flex min-h-11 items-center justify-between">
            <p role="status" className="text-sm font-semibold">전체 {registration.rows.length}벌 중 {registration.selectedCount}벌 선택</p>
            {registration.rows.length > 1 && (
              <button type="button" disabled={registration.saving} onClick={toggleAll} className="min-h-11 text-sm font-semibold text-accent disabled:opacity-40">
                {allSelected ? '전체 해제' : '전체 선택'}
              </button>
            )}
          </div>
          {registration.rows.map((row) => <WardrobeRegistrationItem key={row.candidate.itemId} {...row} disabled={registration.saving}
            onChange={(draft) => registration.actions.edit(row.candidate.itemId, draft)}
            onToggle={() => registration.actions.toggle(row.candidate.itemId)} onEdit={() => setEditingId(row.candidate.itemId)}
            onRemove={() => useUiStore.getState().cancelClassification(row.candidate.itemId)} />)}
        </div>
      </div>
      <footer className="shrink-0 border-t border-line bg-surface px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-[33.5rem]">
          {(registration.saving || !registration.canSave) && (
            <p role="status" className="mb-2 text-center text-xs text-muted">
              {registration.saving ? `${registration.progress.total}벌 중 ${registration.progress.done}벌 처리했어요. 저장 중에는 창을 유지해주세요.`
                : registration.selectedCount === 0 ? '저장할 옷을 선택해 주세요.'
                : missingSeasons ? `${missingSeasons}벌의 계절을 선택해 주세요.` : '선택한 옷의 정보를 확인해 주세요.'}
            </p>
          )}
          <button type="button" onClick={() => void registration.actions.save()} disabled={registration.saving || !registration.canSave} className="min-h-12 w-full rounded-xl bg-ink px-4 font-bold text-surface disabled:bg-sage disabled:text-muted">{registration.saving ? '옷장에 넣는 중…' : `선택한 ${registration.selectedCount}벌 저장`}</button>
        </div>
      </footer>
    </section>
    {editing && <ClassificationConfirmModal key={editing.candidate.itemId} candidate={editing.candidate} initialDraft={editing.draft}
      wardrobeItems={wardrobeItems} wardrobeComparison={wardrobeComparison} onDismiss={() => setEditingId(null)}
      onConfirm={async (id, draft) => { registration.actions.edit(id, draft); setEditingId(null) }} />}
    {confirmClose && <div ref={confirmation} onKeyDown={(event) => trapDialogFocus(event, confirmation.current)}><ConfirmDialog title="옷 등록을 그만할까요?" description="저장한 옷은 유지하고, 아직 저장하지 않은 사진과 입력값은 지워요." confirmLabel="미저장 사진 지우기"
      onCancel={() => setConfirmClose(false)} onConfirm={() => useWardrobeImageAnalysis.getState().resetAnalysis(true)} /></div>}
  </>
}
