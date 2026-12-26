import type { WardrobeItem } from '@closet/types'
import { Check, ChevronRight, GripVertical, Lock } from 'lucide-react'
import { useCallback, useRef } from 'react'
import { useDrag, useDrop } from 'react-dnd'
import { Link, useLocation } from 'react-router-dom'
import {
  placePlanOutfitInDate,
  shouldMovePlanRow,
  type PlanEntry,
} from '../data/weeklyPlan'
import { PlanOutfitThumbnails } from './PlanOutfitThumbnails'
import { getPlanEntryItems } from '../utils/plannerItems'

const WEEKLY_PLAN_OUTFIT = 'weekly-plan-outfit'

export interface WeeklyPlanDragItem {
  type: typeof WEEKLY_PLAN_OUTFIT
  dragKey: string
  date: string
  originalIndex: number
  index: number
  entry: PlanEntry
  items: WardrobeItem[]
  isToday: boolean
  rowWidth: number
  rowHeight: number
  handleOffsetX: number
  handleOffsetY: number
}

interface WeeklyPlanDropResult {
  index: number
}

interface PlanDayRowProps {
  dragKey: string
  entry: PlanEntry
  index: number
  items: WardrobeItem[]
  isToday: boolean
  disabled?: boolean
  canMoveTo: (sourceIndex: number, targetIndex: number) => boolean
  onDragStart: () => void
  onMovePreview: (fromIndex: number, toIndex: number) => void
  onDragEnd: (
    sourceIndex: number,
    targetIndex: number,
    didDrop: boolean,
  ) => void
}

interface PlanDayRowContentProps {
  entry: PlanEntry
  items: WardrobeItem[]
  isToday: boolean
}

/** 날짜 표지와 착장 필름, 상태 캡션을 실제 행과 드래그 미리보기에서 같은 순서로 표시한다. */
export function PlanDayRowContent({
  entry,
  items,
  isToday,
}: PlanDayRowContentProps) {
  return (
    <>
      <span className="plan-week-date" data-current={isToday || undefined}>
        <span className="plan-week-day-label">{entry.dayLabel}{isToday && <span className="plan-week-today-label">오늘</span>}</span>
        <strong className="plan-week-date-number">
          {entry.dayNumber}
        </strong>
      </span>

      <span className="plan-week-entry-caption min-w-0">
        <strong className="block truncate text-sm">
          {entry.title || '코디 미정'}
        </strong>
        <span className="plan-week-caption-status">
          {entry.wornAt && <Check className="shrink-0 text-success" size={12} aria-hidden="true" />}
          <span className="truncate">{entry.wornAt ? '착용 완료' : entry.outfitId ? '착용 확인 전' : '저장된 코디 없음'}</span>
          {entry.outfitId && (entry.occasion || entry.weather) && (
            <span className="plan-week-caption-context truncate"> · {[entry.occasion, entry.weather].filter(Boolean).join(' · ')}</span>
          )}
        </span>
      </span>
      <PlanOutfitThumbnails items={getPlanEntryItems(entry, items)} />

      <ChevronRight className="plan-week-row-chevron size-4 text-muted sm:size-[18px]" aria-hidden="true" />
    </>
  )
}

export function PlanDayRow({
  dragKey,
  entry,
  index,
  items,
  isToday,
  disabled = false,
  canMoveTo,
  onDragStart,
  onMovePreview,
  onDragEnd,
}: PlanDayRowProps) {
  const { pathname, search } = useLocation()
  const backPath = `${pathname}${search}`
  const rowRef = useRef<HTMLDivElement | null>(null)
  const handleRef = useRef<HTMLButtonElement | null>(null)
  const canDrag = Boolean(entry.outfitId) && !entry.wornAt && !disabled
  const [{ isDragging }, drag] = useDrag<
    WeeklyPlanDragItem,
    WeeklyPlanDropResult,
    { isDragging: boolean }
  >(
    () => ({
      type: WEEKLY_PLAN_OUTFIT,
      item: () => {
        const rowRect = rowRef.current?.getBoundingClientRect()
        const handleRect = handleRef.current?.getBoundingClientRect()
        onDragStart()
        return {
          type: WEEKLY_PLAN_OUTFIT,
          dragKey,
          date: entry.date,
          originalIndex: index,
          index,
          entry,
          items,
          isToday,
          rowWidth: rowRect?.width ?? 0,
          rowHeight: rowRect?.height ?? 0,
          handleOffsetX:
            rowRect && handleRect ? handleRect.left - rowRect.left : 0,
          handleOffsetY:
            rowRect && handleRect ? handleRect.top - rowRect.top : 0,
        }
      },
      canDrag,
      isDragging: (monitor) => monitor.getItem().dragKey === dragKey,
      end: (dragged, monitor) =>
        onDragEnd(dragged.originalIndex, dragged.index, monitor.didDrop()),
      collect: (monitor) => ({ isDragging: monitor.isDragging() }),
    }),
    [canDrag, dragKey, entry, index, isToday, items, onDragEnd, onDragStart],
  )
  const [{ isOver }, drop] = useDrop<
    WeeklyPlanDragItem,
    WeeklyPlanDropResult,
    { isOver: boolean }
  >(
    () => ({
      accept: WEEKLY_PLAN_OUTFIT,
      canDrop: (dragged) => !disabled && canMoveTo(dragged.originalIndex, index),
      hover: (dragged, monitor) => {
        const rowElement = rowRef.current
        if (!rowElement || disabled || !canMoveTo(dragged.originalIndex, index) || dragged.index === index) return

        const clientOffset = monitor.getClientOffset()
        if (!clientOffset) return

        const rowRect = rowElement.getBoundingClientRect()
        const pointerY = clientOffset.y - rowRect.top
        if (
          !shouldMovePlanRow(
            dragged.index,
            index,
            pointerY,
            rowRect.height,
          )
        ) {
          return
        }

        onMovePreview(dragged.index, index)
        dragged.date = entry.date
        dragged.entry = placePlanOutfitInDate(entry, dragged.entry)
        dragged.isToday = isToday
        dragged.index = index
      },
      drop: () => ({ index }),
      collect: (monitor) => ({
        isOver: monitor.isOver({ shallow: true }) && monitor.canDrop(),
      }),
    }),
    [canMoveTo, disabled, entry, index, isToday, onMovePreview],
  )

  const connectRow = useCallback(
    (node: HTMLDivElement | null) => {
      rowRef.current = node
      drop(node)
    },
    [drop],
  )
  const connectDragHandle = useCallback(
    (node: HTMLButtonElement | null) => {
      handleRef.current = node
      drag(node)
    },
    [drag],
  )

  return (
    <div
      ref={connectRow}
      className={`plan-week-day relative h-full min-h-0 ${
        isDragging ? 'opacity-0 transition-none' : 'opacity-100 transition'
      } ${
        isOver && !isDragging
          ? 'bg-sage/45'
          : isToday
            ? 'plan-week-day-today'
            : ''
      }`}
      data-plan-date={entry.date}
      data-today={isToday || undefined}
      data-has-outfit={entry.outfitId ? '' : undefined}
      data-drop-target={isOver && !isDragging || undefined}
    >
      <Link
        to={`/plan/${entry.date}?from=${encodeURIComponent(backPath)}`}
        className="plan-week-row-body rounded-[inherit] transition hover:bg-canvas/35"
        aria-current={isToday ? 'date' : undefined}
      >
        <PlanDayRowContent entry={entry} items={items} isToday={isToday} />
      </Link>

      <button
        ref={connectDragHandle}
        type="button"
        disabled={!canDrag}
        className={`plan-week-row-handle touch-none rounded-lg text-muted transition hover:bg-canvas hover:text-ink focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-20 ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        aria-label={
          entry.wornAt
            ? `${entry.dayLabel}요일은 착용 완료하여 옮길 수 없어요`
            : entry.outfitId
              ? `${entry.dayLabel}요일 코디 위치 옮기기`
              : `${entry.dayLabel}요일에는 옮길 코디가 없어요`
        }
      >
        {entry.wornAt ? <Lock className="size-3.5" aria-hidden="true" /> : <GripVertical className="size-4" aria-hidden="true" />}
      </button>
    </div>
  )
}
