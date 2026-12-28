import type { Season } from '@closet/types'
import { RegistrationIcon } from '../features/closet/components/RegistrationIcon'
import { seasonOptions } from '../constants/seasons'
import { SegmentedControl } from './SegmentedControl'
import '../styles/ClosetCategoryControls.css'

type SeasonFilterValue = Season | 'all'

interface SeasonFilterProps {
  className?: string
  value: Season | null
  onChange: (value: Season | null) => void
  /** 옷장과 코디북 목록에서만 작은 계절 아이콘과 선택 효과를 표시한다. */
  presentation?: 'default' | 'closet'
}

/** 계절과 전체 조건을 선택한다. 옷장 표현에서도 기존 SegmentedControl의 선택 이동과 키보드 조작을 그대로 사용한다. */
export function SeasonFilter({
  className = '',
  value,
  onChange,
  presentation = 'default',
}: SeasonFilterProps) {
  const options: Array<{ label: string; value: SeasonFilterValue }> = [{ label: '전체', value: 'all' }, ...seasonOptions]
  return (
    <div className={`season-filter-rail ${className}`}>
      <SegmentedControl<SeasonFilterValue>
        ariaLabel="계절 필터"
        className={presentation === 'closet' ? 'archive-season-tabs closet-season-tabs' : 'archive-season-tabs'}
        value={value ?? 'all'}
        options={options.map((option) => ({
          ...option,
          label: presentation === 'closet'
            ? <><RegistrationIcon name={option.value} size={18} compact /><span>{option.label}</span></>
            : option.label,
        }))}
        onChange={(nextValue) => onChange(nextValue === 'all' ? null : nextValue)}
      />
    </div>
  )
}
