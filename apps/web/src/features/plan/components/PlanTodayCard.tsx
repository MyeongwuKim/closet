import type { WardrobeItem } from '@closet/types'
import type { ReactNode } from 'react'
import { usePlannerEntriesQuery } from '../api/plannerQueries'
import { createEmptyPlanEntry, formatDateOnly, type PlanEntry } from '../data/weeklyPlan'
import { PlanOutfitStage } from './PlanOutfitStage'
import { PlanTodayEmptyState } from './PlanTodayEmptyState'
import { PlannerWearAction } from './PlannerWearAction'
import { PlanCircularGallery, type PlanDateSlide } from './PlanCircularGallery'
import { createPlannerComposerPath } from '../../lookbook/utils/outfitComposerNavigation'

interface PlanTodayCardProps {
  entry: PlanEntry
  items: WardrobeItem[]
  today: string
  status: PlanDateSlide['status']
  onRetry: () => void
  onChooseOutfit: () => void
  onSelectDate: (date: string) => void
  dateNavigation: ReactNode
  historyAction?: ReactNode
  recommendationAction?: ReactNode
}

function shiftDate(date: string, offset: number) {
  const next = new Date(`${date}T00:00:00`)
  next.setDate(next.getDate() + offset)
  return formatDateOnly(next)
}

/** 선택일과 양옆 날짜를 각각 기존 날짜 조회 캐시에서 읽는다. 선택일에만 편집·착용·코디 결정 조작을 제공한다. */
export function PlanTodayCard({ entry, items, today, status, onRetry, onChooseOutfit, onSelectDate, dateNavigation, historyAction, recommendationAction }: PlanTodayCardProps) {
  const previousDate = shiftDate(entry.date, -1)
  const nextDate = shiftDate(entry.date, 1)
  const previous = usePlannerEntriesQuery(previousDate, previousDate)
  const next = usePlannerEntriesQuery(nextDate, nextDate)
  const isToday = entry.date === today
  const formattedDate = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' }).format(new Date(`${entry.date}T00:00:00`))
  const backPath = isToday ? '/plan?view=today' : `/plan?view=today&date=${entry.date}`
  const editPath = `/plan/${entry.date}?from=${encodeURIComponent(backPath)}`
  const hasOutfit = Boolean(entry.outfitId || entry.itemIds.length || entry.previewImageUrl)

  // 선택일에만 조작을 렌더링하고, 코디가 저장되어도 열린 추천 팝업은 같은 위치에 유지한다.
  const centerActions = <>
    {status === 'error' && <button type="button" className="today-choice-button today-choice-primary" onClick={onRetry}>다시 불러오기</button>}
    {status === 'ready' && !hasOutfit && (
      <PlanTodayEmptyState isToday={isToday} editPath={createPlannerComposerPath(entry.date, backPath)} onChooseOutfit={onChooseOutfit} />
    )}
    {recommendationAction}
    {status === 'ready' && hasOutfit && <PlannerWearAction entry={entry} compact />}
  </>

  const createSlide = (dateEntry: PlanEntry, position: PlanDateSlide['position'], slideStatus: PlanDateSlide['status']): PlanDateSlide => ({
    entry: dateEntry,
    position,
    status: slideStatus,
    visual: slideStatus === 'loading' ? <div className="plan-gallery-loading-visual" /> : slideStatus === 'error'
      ? <span className="text-xs text-muted">코디를 확인하지 못했어요</span>
      : <PlanOutfitStage entry={dateEntry} items={items} showEmptyLabel={position === 'center'} />,
    detailPath: position === 'center' && status === 'ready' && hasOutfit ? editPath : undefined,
    detailLabel: `${formattedDate}, ${entry.title || '저장한 코디'}, 옷 설정하기`,
    actions: position === 'center' ? centerActions : undefined,
  })
  const queryStatus = (query: typeof previous): PlanDateSlide['status'] => query.isPending ? 'loading' : query.isError ? 'error' : 'ready'
  const slides = [
    createSlide(previous.data?.find((candidate) => candidate.date === previousDate) ?? createEmptyPlanEntry(previousDate), 'previous', queryStatus(previous)),
    createSlide(entry, 'center', status),
    createSlide(next.data?.find((candidate) => candidate.date === nextDate) ?? createEmptyPlanEntry(nextDate), 'next', queryStatus(next)),
  ]

  return (
    <div className="plan-today-card flex min-h-0 flex-1 flex-col" data-empty={status === 'ready' && !hasOutfit || undefined}>
      {status === 'loading' && <span className="sr-only" role="status" aria-label="하루 플래너를 불러오는 중">하루 플래너를 불러오는 중</span>}
      <PlanCircularGallery slides={slides} today={today} dateNavigation={dateNavigation} onSelect={onSelectDate} />
      <div className="plan-gallery-toolbar">
        {historyAction}
      </div>
    </div>
  )
}
