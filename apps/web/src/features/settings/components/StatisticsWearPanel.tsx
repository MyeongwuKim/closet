import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CountUp } from '../../../components/react-bits/CountUp'
import type { WardrobeStatistics } from '../api/statisticsQueries'
import { StatisticsStyleDistribution } from './StatisticsDistribution'
import { statisticsPercent } from '../utils/statisticsDistribution'
import { WearStatistics } from './WearStatistics'

/** 현재 보유한 옷과 저장 코디 중 확인된 착용 기록이 있는 비율을 표시한다. 빈 옷장에는 비율을 표시하지 않는다. */
function StatisticsUtilization({ data, active }: { data: WardrobeStatistics; active: boolean }) {
  const wornItems = Math.max(0, data.totalItems - data.unwornCount)
  const wornOutfits = Math.max(0, data.totalOutfits - data.unwornOutfitCount)
  const itemPercent = statisticsPercent(wornItems, data.totalItems)

  return <section className="statistics-utilization" aria-label="옷장 활용도">
    <h2>옷장 활용도</h2>
    <div className="statistics-usage-hero">
      <strong>{itemPercent === null ? '—' : <><CountUp value={itemPercent} active={active} /><small>%</small></>}</strong>
      <span>{data.totalItems > 0 ? `${data.totalItems.toLocaleString('ko-KR')}개 중 ${wornItems.toLocaleString('ko-KR')}개 착용 기록` : '아직 보유한 옷이 없어요.'}</span>
    </div>
    <div className="statistics-progress-track" aria-hidden="true"><span style={{ width: `${data.totalItems ? wornItems / data.totalItems * 100 : 0}%` }} /></div>
    <div className="statistics-usage-copy"><span>착용 기록 있음 <b>{wornItems.toLocaleString('ko-KR')}개</b></span><span>기록 없음 <b>{data.unwornCount.toLocaleString('ko-KR')}개</b></span></div>
    <div className="statistics-usage-outfits">
      <strong>코디 활용도</strong>
      <div className="statistics-progress-track" aria-hidden="true"><span style={{ width: `${data.totalOutfits ? wornOutfits / data.totalOutfits * 100 : 0}%` }} /></div>
      <span>{wornOutfits.toLocaleString('ko-KR')} / {data.totalOutfits.toLocaleString('ko-KR')}개</span>
    </div>
    <p className="statistics-utilization-caption">플래너에 남긴 착용 기록 기준</p>
  </section>
}

/** 플래너에서 실제 착용을 확인한 기록으로 옷장 활용도, 순위, 스타일과 기록 진입점을 보여준다. */
export function StatisticsWearPanel({ data, active }: { data: WardrobeStatistics; active: boolean }) {
  return (
    <div className="statistics-wear-panel">
      <StatisticsUtilization data={data} active={active} />
      <WearStatistics data={data} />
      <section className="statistics-report-section">
        <div className="statistics-section-heading"><h2>자주 입은 스타일</h2></div>
        <p className="statistics-section-description">플래너에서 ‘입었어요’로 표시한 기록 기준이에요.</p>
        <StatisticsStyleDistribution entries={data.wornStyles} total={data.wearRecordCount} />
      </section>
      <p className="statistics-footnote">착용 통계는 오늘까지 ‘입었어요’로 표시한 코디로 계산해요. 배정만 한 일정은 제외하며, 코디의 현재 스타일 정보가 반영돼요.</p>
      <Link to="/plan" className="statistics-planner-link">플래너에서 착용 기록 남기기<ChevronRight size={18} aria-hidden="true" /></Link>
    </div>
  )
}
