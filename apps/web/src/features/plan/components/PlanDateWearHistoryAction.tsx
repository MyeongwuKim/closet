import { useId, useRef, useState } from 'react'
import { ChevronRight, Thermometer } from 'lucide-react'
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
        <Thermometer className="plan-date-history-icon" size={22} strokeWidth={1.6} aria-hidden="true" />
        <span className="plan-date-history-copy">
          <strong>기온별 착용 코디</strong>
          <small id={descriptionId}>{description}</small>
        </span>
        <span className="plan-date-history-cta" aria-hidden="true">
          코디 보기 <ChevronRight size={15} strokeWidth={2} />
        </span>
      </button>
      {isOpen && <PlanWearHistorySheet date={entry.date} from={`${location.pathname}${location.search}`} temperature={temperature}
        temperaturePending={temperaturePending} temperatureSource={temperatureSource} onClose={close} />}
    </div>
  )
}
