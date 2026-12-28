import { X } from 'lucide-react'
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { trapDialogFocus } from '../../../lib/dialogFocus'

interface RegistrationSheetProps {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}

/** 옷 등록 폼 밖에 편집창을 열고, 닫았을 때 원래 선택한 항목으로 초점을 돌린다. */
export function RegistrationSheet({ title, onClose, children, footer }: RegistrationSheetProps) {
  const titleId = useId()
  const sheet = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    const previous = document.activeElement
    sheet.current?.querySelector('button')?.focus({ preventScroll: true })
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true })
    }
  }, [])

  useLayoutEffect(() => {
    // 직접 입력 등으로 눌렀던 버튼이 사라져도 Escape는 열린 시트만 닫는다.
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        if (!event.isComposing) onClose()
      } else {
        trapDialogFocus(event, sheet.current)
      }
    }
    document.addEventListener('keydown', handleKeyDown, true)
    return () => document.removeEventListener('keydown', handleKeyDown, true)
  }, [onClose])

  return createPortal(
    <div
      className="option-picker-backdrop fixed inset-0 z-[100] flex items-end justify-center bg-ink/40 sm:items-center sm:p-4"
      onClick={(event) => { if (event.target === event.currentTarget) onClose() }}
    >
      <section
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="option-sheet-enter flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-surface pb-[env(safe-area-inset-bottom)] text-ink sm:rounded-3xl"
        onKeyDown={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 px-5 pt-3 pb-2">
          <h3 id={titleId} className="text-xl font-bold tracking-tight">{title}</h3>
          <button type="button" aria-label={`${title} 닫기`} onClick={onClose}
            className="-mr-2 grid size-11 place-items-center rounded-full text-muted hover:bg-canvas">
            <X size={20} />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
        {footer && <div className="shrink-0 border-t border-line px-5 py-3">{footer}</div>}
      </section>
    </div>,
    document.body,
  )
}
