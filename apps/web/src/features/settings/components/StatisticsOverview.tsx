import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { StatisticsBucket } from '../api/statisticsQueries'
import { StatisticsDistributionLegend, StatisticsShareStrip } from './StatisticsDistribution'
import { statisticsPercent, statisticsSegments, type StatisticsSegment } from '../utils/statisticsDistribution'

const COLOR_PREVIEW_LIMIT = 5

/** 대표 종류와 색상별 전체 보유 비중을 보여준다. 긴 색상 목록은 상위 다섯 색과 나머지 비중을 우선 표시한다. */
export function StatisticsOverview({ categories, colors, totalItems }: {
  categories: StatisticsBucket[]
  colors: StatisticsBucket[]
  totalItems: number
}) {
  const [showAllColors, setShowAllColors] = useState(false)
  const categorySegments = statisticsSegments(categories, 'category')
  const colorSegments = statisticsSegments(colors, 'color')
  const topCategory = categorySegments[0]
  const topColor = colorSegments[0]
  const categoryTies = categories.filter(entry => entry.count === topCategory?.count).length
  const colorTies = colors.filter(entry => entry.count === topColor?.count).length
  const hiddenColors = colorSegments.slice(COLOR_PREVIEW_LIMIT)
  const otherColor: StatisticsSegment = {
    key: 'statistics-other-colors',
    label: `기타 ${hiddenColors.length}가지`,
    count: hiddenColors.reduce((sum, entry) => sum + entry.count, 0),
    color: null,
    tone: '#d9d5cc',
  }
  const palette = hiddenColors.length > 0 ? [...colorSegments.slice(0, COLOR_PREVIEW_LIMIT), otherColor] : colorSegments

  return (
    <div className="statistics-overview">
      <section className="statistics-report-section">
        <div className="statistics-section-heading">
          <h2>옷 종류별 구성</h2>
          {categories.length > 0 && <span>{categories.length}가지 종류</span>}
        </div>
        {topCategory && totalItems > 0 ? <>
          <p className="statistics-category-insight"><strong>{topCategory.label} {statisticsPercent(topCategory.count, totalItems)}%</strong><span>{categoryTies > 1 ? '공동 최다 종류' : '가장 많은 종류'}</span></p>
          <StatisticsShareStrip segments={categorySegments} />
          <StatisticsDistributionLegend entries={categorySegments} total={totalItems} />
        </> : <p className="statistics-empty">옷을 추가하면 종류별 비중을 볼 수 있어요.</p>}
      </section>

      <section className="statistics-report-section">
        <div className="statistics-section-heading">
          <h2>내 옷장의 팔레트</h2>
          {colors.length > 0 && <span>{colors.length}가지 색상</span>}
        </div>
        {topColor && totalItems > 0 ? <>
          <p className="statistics-section-description">{colorTies > 1 ? `최다 색상은 ${topColor.label} 외 ${colorTies - 1}가지예요.` : `가장 많이 가진 색상은 ${topColor.label}예요.`}</p>
          <StatisticsShareStrip segments={palette} palette />
          <StatisticsDistributionLegend entries={showAllColors ? colorSegments : palette} total={totalItems} palette />
          {hiddenColors.length > 0 && <button type="button" aria-expanded={showAllColors}
            onClick={() => setShowAllColors(value => !value)} className="statistics-expand-colors">
            {showAllColors ? '색상 접기' : `모든 색상 보기 (${colors.length}개)`}
            <ChevronDown size={16} className={showAllColors ? 'rotate-180' : ''} aria-hidden="true" />
          </button>}
        </> : <p className="statistics-empty">등록된 색상 정보가 없어요.</p>}
      </section>
      <p className="statistics-footnote">옷마다 등록된 대표 종류와 색상으로 집계했어요.</p>
    </div>
  )
}
