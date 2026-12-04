import { CalendarDays, Columns3, PanelTop } from 'lucide-react'
import { SegmentedControl } from '../../../components/SegmentedControl'

/** today는 선택한 날짜를 표시하는 일간 보기다. week와 month는 주간·월간 보기다. */
export type PlanViewMode = 'today' | 'week' | 'month'

interface PlanViewToggleProps {
  value: PlanViewMode
  onChange: (value: PlanViewMode) => void
}

const planViews = [
  { value: 'today', label: '일간', icon: PanelTop },
  { value: 'week', label: '주간', icon: Columns3 },
  { value: 'month', label: '월간', icon: CalendarDays },
] as const

const planViewOptions = planViews.map(({ value, label, icon: Icon }) => ({
  value,
  label: (
    <>
      <Icon size={17} strokeWidth={1.7} aria-hidden="true" />
      <span>{label}</span>
    </>
  ),
}))

/** 플래너의 일간·주간·월간 보기를 아이콘과 이름으로 구분하고 선택된 보기는 움직이는 채움 배경으로 표시한다. */
export function PlanViewToggle({ value, onChange }: PlanViewToggleProps) {
  return (
    <SegmentedControl
      ariaLabel="플래너 보기 방식"
      className="plan-view-tabs mt-3 sm:mt-6"
      value={value}
      options={planViewOptions}
      onChange={onChange}
    />
  )
}
