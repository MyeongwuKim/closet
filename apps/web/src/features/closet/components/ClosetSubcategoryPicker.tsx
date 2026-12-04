import type { ClothingCategory } from '@closet/types'
import { Check, ChevronDown, X } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { closetCategoryLabels } from '../constants'
import '../../../styles/ClosetCategoryControls.css'

interface ClosetSubcategoryPickerProps {
  category: ClothingCategory
  /** null은 현재 대분류에 속하는 세부 종류 전체를 뜻한다. */
  value: string | null
  options: string[]
  disabled?: boolean
  onChange: (value: string | null) => void
}

/** 목록 도구 행 안에서 세부 종류를 선택한다. 트리거 바로 근처에 비모달 선택창을 열어 배경의 옷 목록을 그대로 유지하며, 선택값은 부모의 필터 처리에 전달한다. */
export function ClosetSubcategoryPicker({ category, value, options, disabled = false, onChange }: ClosetSubcategoryPickerProps) {
  const id = useId()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [openCategory, setOpenCategory] = useState<ClothingCategory | null>(null)
  const isOpen = openCategory === category && !disabled
  const selectedOption = value ?? '전체'

  // 대분류나 로딩 상태가 바뀌어 다른 조건의 선택창이 다시 나타나지 않게 한다.
  if (openCategory !== null && (openCategory !== category || disabled)) setOpenCategory(null)

  useLayoutEffect(() => {
    const trigger = triggerRef.current
    const panel = panelRef.current
    if (!isOpen || !trigger || !panel) return

    const close = (restoreFocus: boolean) => {
      setOpenCategory(null)
      if (restoreFocus) trigger.focus({ preventScroll: true })
    }

    // 뷰포트에 따라 너비와 최대 높이를 제한하고 아래쪽 공간이 작으면 위쪽에 배치한다.
    const position = () => {
      const rect = trigger.getBoundingClientRect()
      const width = Math.min(306, window.innerWidth - 32)
      const below = Math.max(0, window.innerHeight - rect.bottom - 23)
      const above = Math.max(0, rect.top - 23)
      const preferredHeight = Math.min(340, panel.scrollHeight + 2)
      const opensAbove = below < preferredHeight && above > below
      const height = Math.min(preferredHeight, opensAbove ? above : below)
      panel.style.width = `${width}px`
      panel.style.maxHeight = `${height}px`
      panel.style.left = `${Math.min(Math.max(16, rect.left), window.innerWidth - width - 16)}px`
      panel.style.top = `${opensAbove ? rect.top - 7 - height : rect.bottom + 7}px`
      panel.dataset.direction = opensAbove ? 'above' : 'below'
    }

    const dismissOutside = (event: PointerEvent | FocusEvent) => {
      if (!(event.target instanceof Node) || trigger.contains(event.target) || panel.contains(event.target)) return
      close(false)
    }
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      close(true)
    }

    position()
    panel.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true })
    document.addEventListener('pointerdown', dismissOutside, true)
    document.addEventListener('focusin', dismissOutside, true)
    document.addEventListener('keydown', dismissOnEscape, true)
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)

    return () => {
      document.removeEventListener('pointerdown', dismissOutside, true)
      document.removeEventListener('focusin', dismissOutside, true)
      document.removeEventListener('keydown', dismissOnEscape, true)
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
    }
  }, [isOpen])

  const close = () => {
    setOpenCategory(null)
    triggerRef.current?.focus({ preventScroll: true })
  }

  const choose = (next: string | null) => {
    close()
    if (next !== value) onChange(next)
  }
  const choices = [null, ...new Set(options)]
  // URL에 설정된 세부 종류는 조회 옵션이 변경되었더라도 선택값 표시와 전체로 복귀할 수 있는 경로를 유지한다.
  if (value !== null && !choices.includes(value)) choices.push(value)

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="closet-subcategory-trigger"
        aria-label="세부 종류 선택"
        aria-describedby={`${id}-value`}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? id : undefined}
        data-active={value !== null}
        disabled={disabled}
        onClick={() => setOpenCategory(isOpen ? null : category)}
      >
        <span className="closet-subcategory-label" aria-hidden="true">세부 종류</span>
        <strong id={`${id}-value`} title={selectedOption}>{selectedOption}</strong>
        <ChevronDown size={13} aria-hidden="true" />
      </button>
      {isOpen && createPortal(
        <div ref={panelRef} className="closet-subcategory-popover" role="dialog" aria-labelledby={`${id}-title`} id={id}>
          <header>
            <h2 id={`${id}-title`}>{closetCategoryLabels[category]} 세부 종류</h2>
            <button type="button" aria-label="세부 종류 닫기" onClick={close}><X size={16} aria-hidden="true" /></button>
          </header>
          <div className="closet-subcategory-options">
            {choices.map((option) => (
              <button type="button" aria-pressed={option === value} onClick={() => choose(option)} key={option ?? '__all__'}>
                <span>{option ?? '전체'}</span>
                {option === value && <Check size={15} aria-hidden="true" />}
              </button>
            ))}
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
