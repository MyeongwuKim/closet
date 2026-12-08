import type { StatisticsBucket } from '../api/statisticsQueries'
import { statisticsPercent, type StatisticsSegment } from '../utils/statisticsDistribution'

/** 분포별 실제 개수를 너비 비율로 사용하고 색상은 함께 표시하는 목록의 표시색과 일치시킨다. */
export function StatisticsShareStrip({ segments, palette = false }: { segments: StatisticsSegment[]; palette?: boolean }) {
  if (!segments.length) return null
  return <div className={`statistics-share-strip ${palette ? 'statistics-share-strip--palette' : ''}`} aria-hidden="true">
    {segments.filter(entry => entry.count > 0).map(entry =>
      <span key={entry.key} style={{ flexGrow: entry.count, backgroundColor: entry.tone }} />)}
  </div>
}

/** 종류와 색상은 개수·비율을 함께 읽을 수 있는 범례를 제공한다. 팔레트의 경우 한 줄에 한 색상을 표시한다. */
export function StatisticsDistributionLegend({ entries, total, palette = false }: {
  entries: StatisticsSegment[]
  total: number
  palette?: boolean
}) {
  return <ul className={`statistics-distribution-legend ${palette ? 'statistics-distribution-legend--palette' : ''}`}>
    {entries.map(entry => <li key={entry.key}>
      <span className="statistics-legend-chip" aria-hidden="true" style={{ backgroundColor: entry.tone }} />
      <span className="statistics-legend-label">{entry.label}</span>
      <strong className="statistics-legend-count">{entry.count.toLocaleString('ko-KR')}개</strong>
      <span className="statistics-legend-percentage">{statisticsPercent(entry.count, total)}%</span>
    </li>)}
  </ul>
}

/** 스타일은 서로 다른 항목의 착용 횟수와 전체 확인 기록에서 차지하는 비중을 막대로 나타낸다. */
export function StatisticsStyleDistribution({ entries, total }: { entries: StatisticsBucket[]; total: number }) {
  if (!entries.length || !total) return <p className="statistics-empty">스타일을 집계할 착용 기록이 아직 없어요.</p>
  return <ul className="statistics-style-list">
    {entries.map(entry => <li key={entry.key}>
      <span>{entry.label}</span>
      <span aria-hidden="true" className="statistics-progress-track"><span style={{ width: `${entry.count / total * 100}%` }} /></span>
      <strong>{entry.count.toLocaleString('ko-KR')}회</strong>
      <span className="statistics-legend-percentage">{statisticsPercent(entry.count, total)}%</span>
    </li>)}
  </ul>
}
