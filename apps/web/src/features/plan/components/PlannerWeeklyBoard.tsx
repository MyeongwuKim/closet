import { LayoutGroup, useReducedMotion } from 'motion/react'
import { useId } from 'react'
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
  activeDate: string
  assignedDate: string | null
  disabled: boolean
  onSelect: (date: string) => void
}

/** 해당 주의 배정 현황과 날짜별 착장을 유지하며 날짜를 선택한다. 저장된 날짜만 사진과 배정 상태를 표시한다. */
export function PlannerWeeklyDateStrip({ entries, items, activeDate, assignedDate, disabled, onSelect }: WeekStripProps) {
  const indicatorId = useId()
  const reduceMotion = useReducedMotion()
  return (
    <div className="planner-week-board-strip">
      <div className="planner-week-board-period">
        <strong>{entries.length > 0 ? `${formatWeekDate(entries[0].date)} – ${formatWeekDate(entries[entries.length - 1].date)}` : '이번 주'}</strong>
        <span aria-live="polite">{entries.filter(hasPlanEntryOutfit).length} / {entries.length}일 배정</span>
      </div>
      <LayoutGroup id={indicatorId}>
        <div className="planner-week-board-days" role="group" aria-label="설정할 요일">
          {entries.map((entry) => <WeeklyPlanDayButton key={entry.date} entry={entry} items={items}
            isActive={entry.date === activeDate} justAssigned={entry.date === assignedDate} disabled={disabled} onSelect={onSelect} reduceMotion={Boolean(reduceMotion)} />)}
        </div>
      </LayoutGroup>
    </div>
  )
}
