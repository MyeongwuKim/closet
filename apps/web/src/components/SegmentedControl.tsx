import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'

export interface SegmentedControlOption<TValue extends string> {
  label: ReactNode
  value: TValue
}

interface SegmentedControlProps<TValue extends string> {
  ariaLabel: string
  className?: string
  onChange: (value: TValue) => void
  options: ReadonlyArray<SegmentedControlOption<TValue>>
  value: TValue | null
}

function getNextIndex(
  key: string,
  currentIndex: number,
  optionCount: number,
) {
  if (key === 'Home') return 0
  if (key === 'End') return optionCount - 1
  if (key === 'ArrowRight' || key === 'ArrowDown') {
    return (currentIndex + 1) % optionCount
  }
  if (key === 'ArrowLeft' || key === 'ArrowUp') {
    return (currentIndex - 1 + optionCount) % optionCount
  }
  return null
}

export function SegmentedControl<TValue extends string>({
  ariaLabel,
  className = '',
  onChange,
  options,
  value,
}: SegmentedControlProps<TValue>) {
  const selectedIndex = options.findIndex((option) => option.value === value)
  const handleKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    const nextIndex = getNextIndex(event.key, currentIndex, options.length)
    if (nextIndex === null) return

    event.preventDefault()
    onChange(options[nextIndex].value)
    const buttons =
      event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
        '[role="radio"]',
      )
    buttons?.[nextIndex]?.focus()
  }

  return (
    <div
      className={`studio-segmented grid ${className}`}
      data-selected={selectedIndex >= 0}
      style={{
        gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
        '--segment-count': Math.max(1, options.length),
        '--segment-index': Math.max(0, selectedIndex),
      } as CSSProperties}
      role="radiogroup"
      aria-label={ariaLabel}
    >
      {options.map((option, index) => {
        const isSelected = value === option.value

        return (
          <button
            type="button"
            role="radio"
            aria-checked={isSelected}
            tabIndex={isSelected || (value === null && index === 0) ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className="relative text-sm font-medium transition-colors motion-reduce:transition-none focus-visible:z-10"
            key={option.value}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
