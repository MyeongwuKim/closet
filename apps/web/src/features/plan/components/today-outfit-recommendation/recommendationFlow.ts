import type { Season } from '@closet/types'

export type RecommendationStep = 'intro' | 'request' | 'season' | 'result'
export type SeasonChoice = 'current-weather' | Season
export type RecommendationMode = 'today' | 'tomorrow' | 'selected'

export function recommendationDayLabel(mode: RecommendationMode, date: string) {
  if (mode === 'today') return '오늘'
  if (mode === 'tomorrow') return '내일'
  return `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일`
}

export function getSeasonForDate(date: string): Season {
  const month = Number(date.slice(5, 7))
  if (month >= 3 && month <= 5) return 'spring'
  if (month >= 6 && month <= 8) return 'summer'
  if (month >= 9 && month <= 11) return 'autumn'
  return 'winter'
}
