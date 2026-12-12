import { LayoutGroup, useReducedMotion } from 'motion/react'
import { useId, useLayoutEffect, useRef } from 'react'
import type { WardrobeItem } from '@closet/types'
import type { PlanEntry } from '../data/weeklyPlan'
import { hasPlanEntryOutfit } from '../utils/plannerItems'
import { WeeklyPlanDayButton } from './WeeklyPlanDayButton'
import './PlannerWeeklyBoard.css'

function formatWeekDate(date: string) {
  return `${Number(date.slice(5, 7))}.${Number(date.slice(8, 10))}`
}

interface WeekStripProps {
  entries: PlanEntry[]
  items: WardrobeItem[]
  activeDate?: string
  pendingDates: string[]
  disabled: boolean
  onSelect: (date: string) => void
}

/** 해당 주의 배정 현황과 날짜별 착장을 유지하며 날짜를 선택한다. 미저장 초안에는 별도 표시를 붙인다. */
export function PlannerWeeklyDateStrip({ entries, items, activeDate, pendingDates, disabled, onSelect }: WeekStripProps) {
  const indicatorId = useId()
  const reduceMotion = useReducedMotion()
  const daysRef = useRef<HTMLDivElement>(null)
  // 좁은 화면에서 스트립이 가로로 넘칠 때만 자동 선택된 날짜를 보이게 한다.
  useLayoutEffect(() => {
    const days = daysRef.current
    const selected = days?.querySelector('[aria-pressed="true"]')
    if (!days || !selected || days.scrollWidth <= days.clientWidth) return
    const viewport = days.getBoundingClientRect()
    const button = selected.getBoundingClientRect()
    if (button.right > viewport.right) days.scrollLeft += button.right - viewport.right
    else if (button.left < viewport.left) days.scrollLeft -= viewport.left - button.left
  }, [activeDate])
  return (
    <div className="planner-week-board-strip">
      <div className="planner-week-board-period">
        <strong>{entries.length > 0 ? `${formatWeekDate(entries[0].date)} – ${formatWeekDate(entries[entries.length - 1].date)}` : '이번 주'}</strong>
        <span aria-live="polite">{entries.filter(hasPlanEntryOutfit).length} / {entries.length}일 배정</span>
      </div>
      <LayoutGroup id={indicatorId}>
        <div ref={daysRef} className="planner-week-board-days" role="group" aria-label="설정할 요일">
          {entries.map((entry) => <WeeklyPlanDayButton key={entry.date} entry={entry} items={items}
            isActive={entry.date === activeDate} pending={pendingDates.includes(entry.date)} disabled={disabled} onSelect={onSelect} reduceMotion={Boolean(reduceMotion)} />)}
        </div>
      </LayoutGroup>
    </div>
  )
}
