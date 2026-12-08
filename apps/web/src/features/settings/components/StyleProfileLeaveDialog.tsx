import { useLayoutEffect, useRef } from 'react'
import { ConfirmDialog } from '../../../components/ConfirmDialog'
import { trapDialogFocus } from '../../../lib/dialogFocus'

/** 미저장 변경의 폐기 여부를 확인한다. 취소할 경우 원래 입력 또는 닫기 버튼으로 초점을 돌려준다. */
export function StyleProfileLeaveDialog({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
  const confirmationRef = useRef<HTMLDivElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const confirmation = confirmationRef.current
    if (!previousFocus.current && document.activeElement instanceof HTMLElement) previousFocus.current = document.activeElement
    const buttons = confirmation?.querySelectorAll<HTMLButtonElement>('button')
    buttons?.[1]?.focus({ preventScroll: true })
    return () => {
      window.requestAnimationFrame(() => {
        if (confirmation?.isConnected) return
        const previous = previousFocus.current
        if (previous?.isConnected) previous.focus({ preventScroll: true })
      })
    }
  }, [])

  return <div ref={confirmationRef} onKeyDown={event => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onCancel()
    } else trapDialogFocus(event, confirmationRef.current)
  }}>
    <ConfirmDialog title="변경사항을 저장하지 않고 나갈까요?" description="지금 입력한 내용은 저장되지 않아요."
      confirmLabel="저장하지 않고 나가기" cancelLabel="계속 입력하기" onCancel={onCancel} onConfirm={onConfirm} />
  </div>
}
