/**
 * 용도:
 * 날짜의 예보 또는 직접 고른 계절로 코디 추천 조건을 준비한다.
 * 옷장 선택 바에서 채팅으로 진입하면 요청을 먼저 확인한다. 옷 상세에서는 기존 계절 선택을 유지한다.
 */
import { useState } from 'react'
import type { Season, WardrobeItem, WeatherSnapshot } from '@closet/types'
import { useMeQuery } from '../../settings/api/profileQueries'
import { useLocationWeather } from '../../weather/hooks/useLocationWeather'
import { hasWeatherExpired } from '../../weather/utils/weatherRefresh'
import { usePlannerWeekQuery } from '../api/plannerQueries'
import {
  getSeasonForDate,
  type RecommendationMode,
  type RecommendationStep,
  type SeasonChoice,
} from '../components/today-outfit-recommendation/recommendationFlow'
import { getCurrentWeekStart } from '../data/weeklyPlan'

interface RecommendationFlowOptions {
  date: string
  baseItem?: WardrobeItem
  mode: RecommendationMode
  initialWeather?: WeatherSnapshot
  startWithRequest?: boolean
}

export function useTodayOutfitRecommendationFlow({
  date,
  baseItem,
  mode,
  initialWeather,
  startWithRequest,
}: RecommendationFlowOptions) {
  const needsSeasonChoice = (baseItem?.seasons.length ?? 0) > 1
  const startsWithWeather = mode === 'tomorrow' && !baseItem
  const currentSeason = getSeasonForDate(date)
  // 추천을 연 시점의 유효한 예보만 보관한다. 플래너의 갱신으로 실행 중인 추천 조건을 바꾸지 않는다.
  const [initialForecast] = useState(() =>
    initialWeather?.date === date && !hasWeatherExpired(initialWeather, 0) ? initialWeather : null,
  )
  const [step, setStep] = useState<RecommendationStep>(() => {
    if (startWithRequest) return 'request'
    if (mode === 'selected' || needsSeasonChoice) return 'season'
    return startsWithWeather || baseItem ? 'result' : 'intro'
  })
  // 사용자가 직접 선택한 계절 또는 예보 사용 여부를 보관한다.
  const [seasonChoice, setSeasonChoice] = useState<SeasonChoice | null>(() => {
    if (startsWithWeather) return 'current-weather'
    if (needsSeasonChoice) return null
    return baseItem ? baseItem.seasons[0] ?? currentSeason : null
  })
  const meQuery = useMeQuery()
  // 예보가 갱신됐다는 이유로 새 추천을 시작하지 않는다. 열어 둔 추천은 조회한 예보를 유지한다.
  const locationWeather = useLocationWeather(date, {
    autoLoad: startsWithWeather && !initialForecast,
    keepRequestedSnapshot: true,
  })
  const weather = locationWeather.errorMessage
    ? null
    : locationWeather.weather ?? (initialForecast?.date === date ? initialForecast : null)
  const plannerWeekQuery = usePlannerWeekQuery(
    getCurrentWeekStart(new Date(`${date}T00:00:00`)),
  )
  const hasScheduledOutfit = Boolean(
    plannerWeekQuery.data?.find((entry) => entry.date === date)?.itemIds.length,
  )
  const selectedSeason: Season | null =
    seasonChoice === 'current-weather'
      ? weather?.recommendedSeason ?? currentSeason
      : seasonChoice

  /** 직접 고른 계절, 또는 대상 날짜의 예보로 추천을 시작한다. */
  const selectSeason = (choice: SeasonChoice) => {
    if (choice === 'current-weather' && !weather) void locationWeather.actions.loadWeather()
    setSeasonChoice(choice)
    setStep('result')
  }

  return {
    step,
    seasonChoice,
    selectedSeason,
    meQuery,
    plannerWeekQuery,
    hasScheduledOutfit,
    weather,
    locationWeather,
    actions: {
      selectSeason,
      showRequest: () => setStep('request'),
      showIntro: () => setStep('intro'),
      showSeasons: () => setStep('season'),
    },
  }
}
