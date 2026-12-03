import { useRef } from 'react'
import type { IconHandle } from '@animateicons/react'
import { ChevronLeftIcon } from '@animateicons/react/lucide/chevron-left-icon'
import { ChevronRightIcon } from '@animateicons/react/lucide/chevron-right-icon'
import { RotateCcw } from 'lucide-react'
import { formatPlanPeriodLabel } from '../utils/formatPlanPeriodLabel'
import type { PlanViewMode } from './PlanViewToggle'

interface PlanPeriodHeaderProps {
  viewMode: PlanViewMode
  anchorDate: string
  isCurrentPeriod: boolean
  onPrevious: () => void
  onNext: () => void
  onCurrentPeriod: () => void
}

/** 이전·다음 기간과 현재 기간으로 이동한다. 일간에서는 선택 날짜 표지의 현재 날짜 표시나 오늘 복귀 버튼을 제공한다. */
export function PlanPeriodHeader({
  viewMode,
  anchorDate,
  isCurrentPeriod,
  onPrevious,
  onNext,
  onCurrentPeriod,
}: PlanPeriodHeaderProps) {
  const previousIconRef = useRef<IconHandle>(null)
  const nextIconRef = useRef<IconHandle>(null)
  const start = new Date(`${anchorDate}T00:00:00`)
  const period = formatPlanPeriodLabel(viewMode, start)
  if (viewMode === 'today') {
    return (
      <div className="plan-period-header plan-gallery-return" data-view-mode="today">
        <h2 className="sr-only" aria-label={isCurrentPeriod ? '오늘' : period.accessibleLabel}>{isCurrentPeriod ? '오늘' : period.startNumber}</h2>
        {isCurrentPeriod ? <span className="plan-gallery-today-tag" aria-hidden="true">오늘</span> :
          <button type="button" className="plan-gallery-today-button" title="오늘로 이동" aria-description="오늘 날짜로 이동" onClick={onCurrentPeriod}>
            <span><RotateCcw size={14} aria-hidden="true" />오늘</span>
          </button>}
      </div>
    )
  }
  const unitLabel = viewMode === 'week' ? '주' : '달'
  const currentPeriodLabel = viewMode === 'week' ? '이번 주' : '이번 달'

  return (
    <div className="plan-period-header mt-4 flex items-center justify-between gap-2 pb-1 sm:mt-6 sm:gap-4" data-view-mode={viewMode}>
      <div className="plan-period-label min-w-0">
        <p className="col-span-full text-[11px] font-medium leading-4 text-muted sm:text-xs">
          {period.eyebrow}
        </p>
        <div className="w-fit max-w-full">
          <h2
            aria-label={period.accessibleLabel}
            className={`plan-period-title mt-0.5 flex items-baseline whitespace-nowrap font-editorial text-[27px] leading-8 tracking-[-0.05em] sm:text-3xl sm:leading-9 ${period.endNumber ? 'gap-1.5' : 'gap-0'}`}
          >
            <span>{period.startNumber}</span>
            {period.endNumber && (
              <>
                <span aria-hidden="true" className="font-sans text-xl font-normal tracking-normal text-accent">—</span>
                <span>{period.endNumber}</span>
              </>
            )}
            {period.unit && (
              <span className="ml-0.5 font-sans text-base font-medium tracking-normal sm:text-lg">
                {period.unit}
              </span>
            )}
          </h2>
          {period.startCaption && (
            <p className="mt-0.5 flex justify-between text-[11px] leading-4 text-muted sm:text-xs">
              <span>{period.startCaption}</span>
              {period.endCaption && <span>{period.endCaption}</span>}
            </p>
          )}
        </div>
        {viewMode === 'month' && (
          <p className="mt-0.5 text-[11px] leading-4 text-muted sm:text-xs">
            날짜를 눌러 코디를 설정해주세요
          </p>
        )}
      </div>

      <div className="flex shrink-0 gap-1 sm:gap-2">
        <button
          type="button"
          onClick={onCurrentPeriod}
          disabled={isCurrentPeriod}
          className="min-h-11 min-w-11 whitespace-nowrap rounded-full border border-line bg-surface px-2 text-xs font-semibold text-accent enabled:hover:border-accent disabled:bg-sage disabled:text-muted sm:px-3"
        >
          {currentPeriodLabel}
        </button>
        <button
          type="button"
          onMouseEnter={() => previousIconRef.current?.startAnimation()} onMouseLeave={() => previousIconRef.current?.stopAnimation()}
          onClick={() => { previousIconRef.current?.startAnimation(); onPrevious() }}
          className="flex size-11 items-center justify-center rounded-full border border-line bg-surface hover:border-accent"
          aria-label={`이전 ${unitLabel}`}
        >
          <ChevronLeftIcon ref={previousIconRef} size={18} duration={0.7} aria-hidden="true" />
        </button>
        <button
          type="button"
          onMouseEnter={() => nextIconRef.current?.startAnimation()} onMouseLeave={() => nextIconRef.current?.stopAnimation()}
          onClick={() => { nextIconRef.current?.startAnimation(); onNext() }}
          className="flex size-11 items-center justify-center rounded-full border border-line bg-surface hover:border-accent"
          aria-label={`다음 ${unitLabel}`}
        >
          <ChevronRightIcon ref={nextIconRef} size={18} duration={0.7} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
