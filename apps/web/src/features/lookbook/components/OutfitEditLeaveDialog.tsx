import { useId, useLayoutEffect, useRef } from 'react'
import { RotateCcw } from 'lucide-react'
import { trapDialogFocus } from '../../../lib/dialogFocus'
import { useOutfitComposerLeaveGuard } from '../hooks/useOutfitComposerLeaveGuard'

interface Props {
  /** 편집 취소 버튼을 누른 경우에만 true. 브라우저 뒤로가기는 차단된 경로로 구분한다. */
  cancelRequested: boolean
  onContinue: () => void
  onDiscard: () => void
}

/** 변경된 코디 편집 중에만 마운트한다. 취소하면 저장본을 복원하고, 이동 중이었다면 원래 목적지로 이어간다. */
export function OutfitEditLeaveDialog({ cancelRequested, onContinue, onDiscard }: Props) {
  const blocker = useOutfitComposerLeaveGuard(true, { editingSavedOutfit: true })
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useId()
  const description = useId()
  const open = cancelRequested || blocker.state === 'blocked'

  useLayoutEffect(() => {
    const element = dialog.current
    if (!element || !open) return
    element.showModal()
    return () => element.close()
  }, [open])

  const keepEditing = () => {
    if (blocker.state === 'blocked') blocker.reset()
    onContinue()
  }

  if (!open) return null
  return (
    <dialog ref={dialog} role="alertdialog" aria-modal="true" aria-labelledby={title} aria-describedby={description}
      className="m-auto w-[min(336px,90vw)] rounded-3xl bg-surface text-ink shadow-xl backdrop:bg-ink/40"
      onCancel={event => { event.preventDefault(); keepEditing() }}
      onClick={event => { if (event.target === event.currentTarget) keepEditing() }}
      onKeyDown={event => { event.stopPropagation(); trapDialogFocus(event, dialog.current) }}>
      <div className="px-5 py-6">
        <RotateCcw size={26} className="mb-4 text-brand-secondary-ink" aria-hidden />
        <h2 id={title} className="text-xl font-bold">수정을 그만둘까요?</h2>
        <p id={description} className="mt-3 text-sm leading-6 text-muted">
          변경한 내용은 저장되지 않아요.<br />기존 코디는 그대로 남아요.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-2 text-sm font-bold">
          <button type="button" className="col-start-2 row-start-1 min-h-12 rounded-xl bg-accent text-white" onClick={keepEditing}>
            계속 수정
          </button>
          <button type="button" className="col-start-1 row-start-1 min-h-12 rounded-xl bg-danger-soft text-danger" onClick={() => {
            if (blocker.state === 'blocked') blocker.proceed()
            onDiscard()
          }}>변경 취소</button>
        </div>
      </div>
    </dialog>
  )
}
