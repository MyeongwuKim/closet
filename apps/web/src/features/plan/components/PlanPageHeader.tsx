/**
 * 사용 위치: 플래너 화면 → 상단 제목 영역
 *
 * 용도:
 * 옷장·코디북과 같은 제목 규격으로 플래너 이름을 표시한다.
 * 제목 옆 날씨 배지는 하루 보기의 미래 날짜에서는 선택일 예보를, 나머지 보기에서는 오늘 기온을 표시한다.
 *
 * 구조:
 * 보기별 편집 행동은 각 착장 영역에 배치하고 공통 상단에는 날씨를 유지한다.
 */
import { CollectionHeading } from '../../../components/CollectionHeading'
import { PlanHeaderWeather } from './PlanHeaderWeather'
import type { usePlannerLocationWeather } from '../hooks/usePlannerLocationWeather'

interface PlanPageHeaderProps {
  weatherDate: string
  forecast: ReturnType<typeof usePlannerLocationWeather>
  forecastLabel?: string
  historyDate?: string
}

export function PlanPageHeader({
  weatherDate,
  forecast,
  forecastLabel,
  historyDate,
}: PlanPageHeaderProps) {
  return (
    <div>
      <CollectionHeading
        title="플래너"
        titleAccessory={<PlanHeaderWeather key={weatherDate} forecast={forecast} forecastLabel={forecastLabel} historyDate={historyDate} />}
      />
    </div>
  )
}
