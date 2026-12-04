import { Check } from 'lucide-react'
import type { ReactNode } from 'react'

interface CheckboxFieldProps {
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
  children: ReactNode
}

/** 독립적으로 적용·해제하는 조건을 체크 표시와 함께 보여준다. 행 전체에서 선택할 수 있다. */
export function CheckboxField({ checked, disabled = false, onChange, children }: CheckboxFieldProps) {
  return (
    <label className="relative flex min-h-11 w-fit max-w-full items-center gap-2.5 rounded-lg py-1.5 pr-2 text-[13px] font-medium text-ink has-disabled:opacity-50">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.checked)}
        className="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
      />
      <span
        aria-hidden="true"
        className="grid size-6 shrink-0 place-items-center rounded-[7px] border-[1.5px] border-muted bg-surface text-transparent transition-colors peer-checked:border-accent peer-checked:bg-accent peer-checked:text-surface peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent motion-reduce:transition-none"
      >
        <Check size={16} strokeWidth={2.5} />
      </span>
      <span className="min-w-0 leading-5">{children}</span>
    </label>
  )
}
