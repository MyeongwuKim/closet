import { ChevronRight, Images, Shirt } from 'lucide-react'
import { Link } from 'react-router-dom'

export interface StatisticRankEntry {
  key: string
  label: string
  count: number
  imageUrl?: string | null
  imageUrls?: string[]
  href?: string
  onSelect?: () => void
}

interface StatisticsRankingProps {
  entries: StatisticRankEntry[]
  kind: 'item' | 'outfit'
  unit: string
  empty: string
}

/** 저장 코디의 대표 이미지가 없으면 구성한 옷 사진을 최대 네 장까지 표시한다. */
function RankVisual({ entry, kind }: Pick<StatisticsRankingProps, 'kind'> & { entry: StatisticRankEntry }) {
  if (entry.imageUrl) {
    return <img src={entry.imageUrl} alt="" loading="lazy" decoding="async" className="size-full object-contain p-1" />
  }
  if (kind === 'outfit') {
    const images = entry.imageUrls?.slice(0, 4) ?? []
    return images.length > 0 ? (
      <span className={`grid size-full gap-0.5 p-1 ${images.length > 1 ? 'grid-cols-2' : 'grid-cols-1'} ${images.length > 2 ? 'grid-rows-2' : 'grid-rows-1'}`}>
        {images.map((url, index) => <img key={`${url}-${index}`} src={url} alt="" loading="lazy" decoding="async" className="size-full min-h-0 min-w-0 rounded bg-surface object-contain" />)}
      </span>
    ) : <Images size={24} strokeWidth={1.5} aria-hidden="true" />
  }
  return <Shirt size={24} strokeWidth={1.5} aria-hidden="true" />
}

/** 착용 횟수 순으로 정렬된 최대 다섯 옷·코디를 사진과 함께 표시하고 기존 상세 이동을 유지한다. */
export function StatisticsRanking({ entries, kind, unit, empty }: StatisticsRankingProps) {
  if (entries.length === 0) return <p className="statistics-empty">{empty}</p>

  const hasTie = new Set(entries.map(entry => entry.count)).size !== entries.length
  return <>
    <ol className="statistics-rank-list" aria-label="착용 순위">
      {entries.map((entry, index) => {
        const countLabel = `${entry.count.toLocaleString('ko-KR')}${unit}`
        const content = <>
          <span className="statistics-rank-number" aria-hidden="true">{index + 1}</span>
          <span className="statistics-rank-photo" aria-hidden="true"><RankVisual entry={entry} kind={kind} /></span>
          <span className="statistics-rank-name">{entry.label}</span>
          <span className="statistics-rank-count">{entry.count.toLocaleString('ko-KR')}<small>{unit}</small></span>
          {(entry.href || entry.onSelect) && <ChevronRight size={16} className="shrink-0 text-muted" aria-hidden="true" />}
        </>
        const label = `${index + 1}위 ${entry.label}, ${countLabel} 상세 보기`
        return <li key={entry.key}>
          {entry.href ? <Link to={entry.href} className="statistics-rank-row" aria-label={label}>{content}</Link>
            : entry.onSelect ? <button type="button" onClick={entry.onSelect} className="statistics-rank-row" aria-label={label}>{content}</button>
              : <div className="statistics-rank-row">{content}</div>}
        </li>
      })}
    </ol>
    {hasTie && <p className="statistics-footnote">착용 횟수가 같으면 이름순으로 표시해요.</p>}
  </>
}
