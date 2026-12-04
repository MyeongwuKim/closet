import type { Season } from '@closet/types'
import { CirclePlus, Leaf, Snowflake, Sprout, Sun } from 'lucide-react'
import { seasonOptions } from '../constants/seasons'
import { SegmentedControl } from './SegmentedControl'
import '../styles/ClosetCategoryControls.css'

type SeasonFilterValue = Season | 'all'

interface SeasonFilterProps {
  className?: string
  value: Season | null
  onChange: (value: Season | null) => void
  /** 옷장에서는 아이콘과 밝은 선택 면을 사용하고 기존 코디북 표현은 유지한다. */
  presentation?: 'default' | 'closet'
}

const seasonIcons = { all: CirclePlus, spring: Sprout, summer: Sun, autumn: Leaf, winter: Snowflake }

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
      options={options.map((option) => {
        const Icon = seasonIcons[option.value]
        return {
          ...option,
          label: presentation === 'closet' ? <><Icon aria-hidden="true" size={15} strokeWidth={1.6} /><span>{option.label}</span></> : option.label,
        }
      })}
      onChange={(nextValue) =>
        onChange(nextValue === 'all' ? null : nextValue)
      }
    />
    </div>
  )
}
