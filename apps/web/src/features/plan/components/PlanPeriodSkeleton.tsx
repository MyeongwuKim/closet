interface PlanPeriodSkeletonProps {
  viewMode: 'today' | 'week' | 'month'
  monthWeekCount?: number
  weekTodayIndex?: number
}

function PlanTodaySkeleton() {
  return (
    <div className="plan-today-card flex min-h-0 flex-1 flex-col" aria-hidden="true">
      <div className="plan-circular-gallery">
        <div className="plan-gallery-track">
          {(['previous', 'center', 'next'] as const).map((position) => (
            <div key={position} className="plan-gallery-card" data-position={position}>
              <div className="plan-gallery-card-content">
                <div className="plan-gallery-date">
                  <span className="plan-gallery-placeholder-line" />
                  {position === 'center' && <span className="plan-gallery-today-tag h-6 w-12 bg-line/45" />}
                </div>
                <div className="plan-gallery-visual"><div className="plan-gallery-loading-visual" /></div>
                <span className="plan-gallery-placeholder-line" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function PlanWeekSkeleton({ todayIndex }: { todayIndex: number }) {
  return (
    <div className="plan-week-rows motion-safe:animate-pulse">
      {Array.from({ length: 7 }, (_, index) => (
        <div
          className="plan-week-row-body plan-week-skeleton-row"
          data-featured={index === todayIndex || undefined}
          aria-hidden="true"
          key={index}
        >
          <span className="plan-week-date">
            <span className="h-2 w-5 rounded-full bg-line/45" />
            <span className="h-5 w-7 rounded-md bg-line/55" />
          </span>
          <span className="plan-week-entry-caption min-w-0">
            <span className="block h-3.5 w-4/5 rounded-full bg-line/55" />
            <span className="mt-1 block h-3 w-3/5 rounded-full bg-line/30" />
          </span>
          <span className="plan-week-thumbnails" data-count="4">
            <span className="plan-week-photo rounded-md bg-line/35" />
            <span className="plan-week-photo rounded-md bg-line/25" />
            <span className="plan-week-photo rounded-md bg-line/20" />
            <span className="plan-week-photo rounded-md bg-line/20" />
          </span>
          <span className="block size-3 rounded-full bg-line/45" />
        </div>
      ))}
    </div>
  )
}

function PlanMonthSkeleton({ weekCount }: { weekCount: number }) {
  return (
    <section className="plan-month-calendar motion-safe:animate-pulse overflow-hidden">
      <div className="plan-month-index-summary" aria-hidden="true">
        <span className="h-3 w-20 rounded bg-white/25" />
        <span className="h-3 w-20 rounded bg-white/25" />
      </div>
      <div className="plan-month-weekdays grid grid-cols-7">
        {Array.from({ length: 7 }, (_, index) => (
          <span
            className="mx-auto my-[9px] block h-2.5 w-4 rounded-full bg-white/30"
            aria-hidden="true"
            key={index}
          />
        ))}
      </div>

      <div className="plan-month-calendar-days grid grid-cols-7"
        style={{ gridTemplateRows: `repeat(${weekCount}, minmax(var(--plan-month-row-min), 1fr))` }}>
        {Array.from({ length: weekCount * 7 }, (_, index) => (
          <div
            className="plan-month-calendar-day"
            data-has-outfit={index % 3 !== 1 || undefined}
            aria-hidden="true"
            key={index}
          >
            <span className="plan-month-calendar-date shrink-0 rounded-full bg-line/45" />
            {index % 3 !== 1 && (
              <span className="plan-month-calendar-preview rounded-md bg-line/25" />
            )}
          </div>
        ))}
      </div>
    </section>
  )
}

/** 선택한 플래너 보기와 같은 카드 구조를 유지하며 조회 중 상태를 표시한다. */
export function PlanPeriodSkeleton({ viewMode, monthWeekCount = 6, weekTodayIndex = -1 }: PlanPeriodSkeletonProps) {
  const loadingLabel =
    viewMode === 'today'
      ? '하루 플래너를 불러오는 중'
      : viewMode === 'week'
      ? '주간 플래너를 불러오는 중'
      : '월간 플래너를 불러오는 중'

  return (
    <div
      role="status"
      aria-label={loadingLabel}
      className={`flex flex-1 flex-col${viewMode === 'today' ? ' min-h-0' : ''}`}
    >
      <span className="sr-only">{loadingLabel}</span>
      {viewMode === 'today' ? (
        <PlanTodaySkeleton />
      ) : viewMode === 'week' ? (
        <PlanWeekSkeleton todayIndex={weekTodayIndex} />
      ) : (
        <PlanMonthSkeleton weekCount={monthWeekCount} />
      )}
    </div>
  )
}
