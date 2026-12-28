import type { ClothingCategory } from '@closet/types'
import { ChevronLeft } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { closetCategoryLabels } from '../constants'

interface ClosetSubcategoryPickerProps {
  category: ClothingCategory
  value: string | null
  options: string[]
  isLoading: boolean
  onBack: () => void
  onChange: (value: string | null) => void
}

/** 뒤로가기 버튼은 고정하고 선택한 종류가 가려질 때만 칩 목록을 이동한다. */
export function ClosetSubcategoryPicker({ category, value, options, isLoading, onBack, onChange }: ClosetSubcategoryPickerProps) {
  const rail = useRef<HTMLDivElement>(null)
  const selected = useRef<HTMLButtonElement>(null)
  const choices = [...new Set(options)]
  if (value && !choices.includes(value)) choices.push(value)

  useLayoutEffect(() => {
    const container = rail.current
    const button = selected.current
    if (!container || !button) return
    const reveal = () => {
      const bounds = container.getBoundingClientRect()
      const chip = button.getBoundingClientRect()
      if (chip.left < bounds.left) container.scrollLeft += chip.left - bounds.left
      else if (chip.right > bounds.right) container.scrollLeft += chip.right - bounds.right
    }
    reveal()
    const observer = new ResizeObserver(reveal)
    observer.observe(container)
    return () => observer.disconnect()
  }, [value, isLoading])

  return (
    <div role="group" aria-label={`${closetCategoryLabels[category]} 세부 종류`} className="flex min-w-0 items-center gap-2"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          onBack()
        }
      }}>
      <button type="button" aria-label="큰 카테고리로 돌아가기" onClick={onBack}
        className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-surface text-ink focus-visible:outline-offset-[-3px]">
        <ChevronLeft size={20} aria-hidden="true" />
      </button>
      <div ref={rail} aria-busy={isLoading} className="scrollbar-hidden flex min-w-0 gap-2 overflow-x-auto overscroll-x-contain">
        {[null, ...(isLoading ? [] : choices)].map(option => (
          <button type="button" key={option === null ? 'all' : `kind-${option}`} ref={option === value ? selected : undefined}
            aria-pressed={option === value} onClick={() => onChange(option === value ? null : option)}
            className="closet-kind-chip">
            <span>{option ?? `${closetCategoryLabels[category]} 전체`}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
