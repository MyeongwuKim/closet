import { Pencil } from 'lucide-react'
import type { PlanEntry } from '../data/weeklyPlan'

interface PlanWeekBoardHeaderProps {
  entries?: PlanEntry[]
  onEdit?: () => void
}

/** 주간 착장 목록에 배정 현황과 편집 행동을 붙인다. 조회 전에는 수치를 추정하지 않고 같은 위치에 편집 영역을 유지한다. */
export function PlanWeekBoardHeader({ entries, onEdit }: PlanWeekBoardHeaderProps) {
  const assignedCount = entries?.filter((entry) => entry.outfitId || entry.itemIds.length > 0).length
  return (
    <div className="plan-week-board-header" role="group" aria-label="주간 코디 관리">
      <div className="plan-week-board-copy">
        <span className="plan-week-board-label">코디 배정 {assignedCount !== undefined && <strong>{assignedCount}/7일</strong>}</span>
        {entries?.some((entry) => entry.wornAt) && <p className="plan-week-move-note">착용 완료 날짜를 포함한 범위는 옮길 수 없어요.</p>}
      </div>
      <button type="button" className="plan-week-edit" onClick={onEdit} disabled={!onEdit} aria-label="일주일 코디 설정">
        <Pencil size={16} aria-hidden="true" strokeWidth={1.8} />
        <span>주간 편집</span>
      </button>
    </div>
  )
}
