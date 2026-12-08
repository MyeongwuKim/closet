import type { StatisticsBucket } from '../api/statisticsQueries'

const categoryTones = [
  '#725349', '#aa8978', '#d6ad9b', '#c5b7a8', '#e3dad0',
  '#ac9b8d', '#b87966', '#92776a', '#d2c6ba',
]

/** 모수를 기준으로 비율을 표시한다. 데이터가 없을 때는 백분율을 만들지 않는다. */
export function statisticsPercent(count: number, total: number) {
  return total > 0 ? Math.round(count / total * 100) : null
}

export interface StatisticsSegment extends StatisticsBucket {
  tone: string
}

/** 종류는 웨어룸 팔레트의 순위별 색, 등록된 색상은 실제 대표 색을 사용한다. */
export function statisticsSegments(entries: StatisticsBucket[], kind: 'category' | 'color'): StatisticsSegment[] {
  return entries.map((entry, index) => ({
    ...entry,
    tone: kind === 'category' ? categoryTones[index % categoryTones.length] : entry.color ?? '#d9d5cc',
  }))
}

