import { formatRecentWearLabel, getDaysSinceWear } from '../../../utils/wearDate'

/** 빠른 선택과 조합 보드의 좁은 영역에서도 같은 기준으로 마지막 착용일을 표시한다. */
export function StudioWearLabel({ date, today }: { date?: string; today: string }) {
  const days = date ? getDaysSinceWear(date, today) : null
  if (!date || days === null || days < 0) return <small className="studio-wear">착용 기록 없음</small>
  const label = days <= 7 ? formatRecentWearLabel(date, today)
    : days < 14 ? days + '일 전 착용'
    : days < 35 ? Math.floor(days / 7) + '주 전 착용'
    : date.slice(0, 10).replaceAll('-', '.') + ' 착용'
  return <small className="studio-wear" data-recent={days <= 7}>{label}</small>
}
