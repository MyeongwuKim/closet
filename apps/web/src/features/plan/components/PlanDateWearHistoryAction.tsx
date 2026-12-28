import { useId, useRef, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { PlanWearHistorySheet } from '../../wear-history/components/PlanWearHistorySheet'
import { formatWearTemperature } from '../../wear-history/utils/temperatureHistory'
import type { usePlannerLocationWeather } from '../hooks/usePlannerLocationWeather'
import type { PlanEntry } from '../data/weeklyPlan'

interface Props {
  entry: PlanEntry
  today: string
  isEntryLoading: boolean
  forecast: ReturnType<typeof usePlannerLocationWeather>
}

/** 모든 일간 날짜에서 현재 선택일의 기온에 맞는 착용 코디 목록을 바로 연다. 기온이 없다면 전체 기록으로 명확히 안내한다. */
export function PlanDateWearHistoryAction({ entry, today, isEntryLoading, forecast }: Props) {
  const location = useLocation()
  const descriptionId = useId()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [openedAt, setOpenedAt] = useState<string | null>(null)
  const isOpen = openedAt === location.key
  const isPast = entry.date < today
  const recordedTemperature = entry.manualWearTemperatureC ?? entry.wearTemperatureC ?? entry.wearForecastTemperatureC ?? null
  const matchingWeather = forecast.isEnabled && forecast.weather?.date === entry.date ? forecast.weather : null
  const temperature = isPast ? recordedTemperature : matchingWeather?.meanTemperatureC ?? recordedTemperature
  const temperaturePending = isPast ? isEntryLoading
    : temperature == null && (forecast.isCheckingPermission || (forecast.isEnabled && !forecast.errorMessage && !matchingWeather))
  const temperatureSource = !isPast && matchingWeather?.meanTemperatureC != null ? '예보' : '착용 기록'
  const description = temperaturePending ? '선택한 날짜의 기온 확인 중'
    : temperature != null ? `${temperatureSource} ${formatWearTemperature(temperature)}와 비슷한 날의 코디`
      : '기온 정보 없음 · 전체 착용 기록 보기'
  const close = () => {
    setOpenedAt(null)
    window.requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }))
  }

  return (
    <div className="plan-date-history-action">
      <button ref={triggerRef} type="button" onClick={() => setOpenedAt(location.key)} aria-haspopup="dialog" aria-expanded={isOpen}
        aria-label="기온별 착용 코디 보기" aria-describedby={descriptionId} className="plan-date-history-entry">
        <svg className="plan-date-history-icon" width="40" height="44" viewBox="0 0 40 44" fill="none"
          stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <circle cx="13" cy="14" r="6" fill="#f4ce9e" stroke="none" />
          <path d="M13 4v2M3 14H1M6 7 4 5M20 7l2-2M13 22v2M5 20l-2 2" />
          <path d="M19 12a4 4 0 0 1 8 0v14a8 8 0 1 1-8 0Z" fill="var(--color-surface)" />
          <path d="M23 18v14M31 14h4m-4 5h2m-2 5h4" />
          <circle cx="23" cy="32" r="3" fill="currentColor" />
        </svg>
        <span className="plan-date-history-copy">
          <strong>기온별 착용 코디</strong>
          <small id={descriptionId}>{description}</small>
        </span>
        <span className="plan-date-history-cta" aria-hidden="true">
          <ArrowRight size={20} strokeWidth={1.6} />
        </span>
      </button>
      {isOpen && <PlanWearHistorySheet date={entry.date} from={`${location.pathname}${location.search}`} temperature={temperature}
        temperaturePending={temperaturePending} temperatureSource={temperatureSource} onClose={close} />}
    </div>
  )
}
