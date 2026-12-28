import type { WardrobeItem } from '@closet/types'
import { Link } from 'react-router-dom'
import { Check } from 'lucide-react'
import { ClosetItemVisual } from '../../closet/components/ClosetItemVisual'
import type { MonthCalendarDay, PlanEntry } from '../data/weeklyPlan'
import { getPlanEntryItems } from '../utils/plannerItems'

interface PlanMonthCalendarProps {
  days: MonthCalendarDay[]
  entries: PlanEntry[]
  items: WardrobeItem[]
  monthKey: string
  today: string
  /** 배정 팝업에서는 같은 날짜 그리드에서 빈 날과 코디가 있는 날을 표시하고 선택만 받는다. */
  selection?: {
    date: string
    onSelect: (date: string) => void
    isLoading: boolean
    disabled: boolean
  }
}

const weekdayLabels = ['월', '화', '수', '목', '금', '토', '일']

function CalendarStatusMark({ occupied }: { occupied?: boolean }) {
  return <span aria-hidden="true" className={`size-2 shrink-0 rounded-full border ${occupied ? 'border-accent bg-accent' : 'border-muted'}`} />
}

/** 같은 월간 날짜 그리드에서 월간 플래너는 코디를 열고 배정 팝업은 날짜를 고른다. */
export function PlanMonthCalendar({
  days,
  entries,
  items,
  monthKey,
  today,
  selection,
}: PlanMonthCalendarProps) {
  const entryByDate = new Map(entries.map((entry) => [entry.date, entry]))
  const backPath = `/plan?view=month&month=${monthKey}`
  const todayEntry = !selection && today.startsWith(monthKey) && days.length <= 35 ? entryByDate.get(today) : undefined
  const todayItems = todayEntry ? getPlanEntryItems(todayEntry, items) : []
  // 월 경계에 함께 보이는 전후 달 날짜는 이달의 배정·실제 착용 집계에 포함하지 않는다.
  const monthOutfits = selection ? [] : entries.filter((entry) => entry.date.startsWith(monthKey) && entry.outfitId)
  const wornCount = monthOutfits.filter((entry) => entry.date <= today && entry.wornAt).length

  return (
    <section aria-label={selection ? '담을 날짜' : undefined}
      className={selection ? 'mt-2 overflow-hidden rounded-xl border border-line bg-surface' : 'plan-month-calendar overflow-hidden'}>
      {!selection && <div className="plan-month-index-summary" role="group" aria-label="이달의 코디 현황">
        <span><span aria-hidden="true" className="size-2 self-center rounded-full bg-sage" />코디 배정 <strong>{monthOutfits.length}일</strong></span>
        <span><Check size={14} strokeWidth={3} className="self-center" aria-hidden="true" />착용 완료 <strong>{wornCount}일</strong></span>
      </div>}
      <div className={selection ? 'grid shrink-0 grid-cols-7 border-b border-line bg-canvas/70' : 'plan-month-weekdays grid shrink-0 grid-cols-7'}>
        {weekdayLabels.map((label, index) => (
          <span
            className={`py-1.5 text-center text-xs font-semibold ${
              index === 6 ? 'text-accent' : 'text-muted'
            }`}
            key={label}
          >
            {label}
          </span>
        ))}
      </div>

      {/* 배정 달력은 주 수가 달라도 이전·다음 달과 저장 버튼의 위치를 유지한다. */}
      <div className={selection ? 'grid min-h-[16.5rem] auto-rows-fr grid-cols-7' : 'plan-month-calendar-days grid grid-cols-7'}
        style={selection ? undefined : { gridTemplateRows: `repeat(${days.length / 7}, minmax(var(--plan-month-row-min), 1fr))` }}>
        {days.map((day, index) => {
          const entry = entryByDate.get(day.date)
          const isToday = day.date === today
          if (selection) {
            const occupied = Boolean(entry?.outfitId)
            const stateLabel = occupied ? '코디 있음' : '비어 있음'
            const isSelected = selection.date === day.date
            return <button key={day.date} type="button" onClick={() => selection.onSelect(day.date)}
              aria-pressed={isSelected} aria-current={isToday ? 'date' : undefined}
              aria-label={`${day.date}${!day.isCurrentMonth || selection.isLoading ? '' : `, ${stateLabel}`}`}
              title={entry?.title || undefined} disabled={selection.disabled || !day.isCurrentMonth || Boolean(entry?.wornAt)}
              className={`flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 border-t border-line text-sm font-semibold transition-colors focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent disabled:cursor-default ${
                index % 7 === 6 ? '' : 'border-r'
              } ${isSelected ? 'bg-sage text-ink ring-1 ring-inset ring-accent' : 'enabled:hover:bg-canvas'} ${
                !day.isCurrentMonth ? 'text-muted' : isToday ? 'text-accent' : ''
              }`}>
              <span>{day.dayNumber}</span>
              <span className="grid size-3 place-items-center">
                {day.isCurrentMonth && !selection.isLoading && <CalendarStatusMark occupied={occupied} />}
              </span>
            </button>
          }
          const outfitItems = entry ? getPlanEntryItems(entry, items) : []
          const firstItem = outfitItems[0]
          const hasArchivedItems = outfitItems.some((item) => item.archivedAt)

          return (
            <Link
              to={`/plan/${day.date}?from=${encodeURIComponent(backPath)}`}
              className={`plan-month-calendar-day relative transition hover:bg-canvas focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${
                day.isCurrentMonth ? 'plan-month-current' : 'plan-month-other text-muted'
              }`}
              data-has-outfit={Boolean(entry?.outfitId || firstItem) || undefined}
              data-worn={Boolean(entry?.wornAt) || undefined}
              aria-label={`${day.date}${entry?.title ? `, ${entry.title}` : ', 저장된 코디 없음'}${entry?.wornAt ? ', 착용 완료' : ''}${hasArchivedItems ? ', 삭제된 옷 포함' : ''}`}
              title={entry?.title ?? undefined}
              aria-current={isToday ? 'date' : undefined}
              key={day.date}
            >
              <span
                className={`plan-month-calendar-date flex shrink-0 items-center justify-center text-xs font-semibold ${
                  isToday ? 'bg-ink text-white' : ''
                }`}
              >
                {day.dayNumber}
              </span>
              {entry?.wornAt ? (
                <span className="plan-month-worn-mark bg-ink! text-surface!" role="img" aria-label="착용 완료">
                  <Check size={11} strokeWidth={3} aria-hidden="true" />
                </span>
              ) : entry?.outfitId && (
                <span className="plan-month-worn-mark bg-transparent!" role="img" aria-label="코디 배정">
                  <span className="size-2 rounded-full bg-accent" />
                </span>
              )}

              {firstItem ? (
                <>
                  <span className="plan-month-calendar-preview relative flex overflow-hidden" data-count={Math.min(outfitItems.length, 2)}>
                    {outfitItems.slice(0, 2).map((item) => <span className="month-outfit-item" key={item.id}>
                      <ClosetItemVisual item={item} compact />
                    </span>)}
                    <span className="month-outfit-count" aria-label={`${entry?.itemIds.length ?? 0}개 아이템`}>
                      {hasArchivedItems && <span>삭제 · </span>}{entry?.itemIds.length ?? 0}개
                    </span>
                  </span>
                  <strong className="plan-month-calendar-caption shrink-0 truncate text-xs leading-4 font-medium" title={entry?.title ?? undefined}>
                    {entry?.title}
                  </strong>
                </>
              ) : null}
            </Link>
          )
        })}
      </div>
      {todayEntry?.outfitId && <Link to={`/plan/${today}?from=${encodeURIComponent(backPath)}`} className="month-today-preview" aria-label="오늘 코디 자세히 보기">
        <span className="month-today-preview-date"><small>오늘</small><strong>{Number(today.slice(-2))}<span>일</span></strong></span>
        <span className="month-today-preview-photos" aria-hidden="true">{todayItems.slice(0, 3).map((item) => <span key={item.id}><ClosetItemVisual item={item} compact /></span>)}</span>
        <span className="month-today-preview-copy"><strong>{todayEntry.title || '저장한 코디'}</strong><small>{todayEntry.wornAt ? '착용 완료 · ' : ''}코디 보기 →</small></span>
      </Link>}
      {selection && <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 border-t border-line px-2 py-2 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5"><CalendarStatusMark />빈 날짜</span>
        <span className="inline-flex items-center gap-1.5"><CalendarStatusMark occupied />코디 있음</span>
      </div>}
    </section>
  )
}
