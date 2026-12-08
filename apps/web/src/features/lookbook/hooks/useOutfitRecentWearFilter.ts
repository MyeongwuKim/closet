import { useState } from 'react'
import { getKoreaPlannerToday } from '../../plan/utils/plannerWear'
import { defaultWearReminderPreferences, useMeQuery } from '../../settings/api/profileQueries'

/** 옷 선택을 열 때 숨기기를 끈 상태에서 시작하고, 기존 저장 기간을 초기값으로 쓰고, 선택 화면에서 기간을 변경한다. */
export function useOutfitRecentWearFilter() {
  const [hideRecentlyWorn, setHideRecentlyWorn] = useState(false)
  const [selectedDays, setRecentWearDays] = useState<number | null>(null)
  const { data: viewer } = useMeQuery()
  const recentWearDays = selectedDays ?? viewer?.wearReminderPreferences?.intervalDays ?? defaultWearReminderPreferences.intervalDays

  return { recentWearDays, setRecentWearDays, today: getKoreaPlannerToday(), hideRecentlyWorn, setHideRecentlyWorn }
}
