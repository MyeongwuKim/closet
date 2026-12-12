import type { WardrobeItem } from '@closet/types'
import { motion } from 'motion/react'
import { Check, LockKeyhole, Plus, Shirt } from 'lucide-react'
import type { PlanEntry } from '../data/weeklyPlan'
import { getPlanEntryItems, hasPlanEntryOutfit } from '../utils/plannerItems'

interface WeeklyPlanDayButtonProps {
  entry: PlanEntry
  items: WardrobeItem[]
  isActive: boolean
  pending: boolean
  reduceMotion: boolean
  disabled: boolean
  onSelect: (date: string) => void
}

/** 날짜별 실제 배정 사진과 상태를 보여준다. 선택은 편집 날짜만 바꾸며, 착용 완료 날짜도 기록 조회를 위해 선택할 수 있다. */
export function WeeklyPlanDayButton({ entry, items, isActive, pending, reduceMotion, disabled, onSelect }: WeeklyPlanDayButtonProps) {
  const hasOutfit = hasPlanEntryOutfit(entry)
  const outfitItems = getPlanEntryItems(entry, items)
  const coverItem = outfitItems.find((item) => Boolean(item.imageUrl || item.originalImageUrl))
  const coverUrl = coverItem?.imageUrl ?? coverItem?.originalImageUrl ?? entry.previewImageUrl

  return (
    <button type="button" onClick={() => onSelect(entry.date)} disabled={disabled} className="planner-week-day"
      aria-pressed={isActive} data-pending={pending}
      aria-label={`${entry.dayLabel}요일 ${entry.dayNumber}, ${hasOutfit ? `${entry.title || '저장한 코디'}, ${pending ? '저장 대기' : '설정됨'}` : pending ? '비우기 저장 대기' : '저장된 코디 없음'}${entry.wornAt ? ', 착용 완료' : ''}${outfitItems.some((item) => item.archivedAt) ? ', 삭제된 옷 포함' : ''}`}>
      {isActive && <motion.span aria-hidden="true" layoutId="planner-week-active-date" className="planner-week-day-indicator"
        transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 36 }} />}
      <span className="planner-week-day-label">{entry.dayLabel}</span>
      <strong>{entry.dayNumber}</strong>
      <span className="planner-week-day-visual" data-empty={!hasOutfit} aria-hidden="true">
        {hasOutfit ? coverUrl ? <img src={coverUrl} alt="" className="size-full object-contain" />
            : <Shirt size={19} strokeWidth={1.5} />
          : <Plus size={15} strokeWidth={1.5} />}
      </span>
      <span className="planner-week-day-status" aria-hidden="true">{entry.wornAt ? <LockKeyhole size={12} /> : pending ? <span className="planner-week-day-pending" /> : hasOutfit ? <Check size={13} /> : '—'}</span>
    </button>
  )
}
