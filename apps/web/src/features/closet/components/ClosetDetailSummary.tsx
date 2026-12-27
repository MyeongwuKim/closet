import type { WardrobeItem } from '@closet/types'
import { useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { seasonLabels } from '../../../constants/seasons'
import { formatRecentWearLabel } from '../../../utils/wearDate'
import { closetCategoryLabels } from '../constants'
import { getWardrobeItemCategories } from '../utils/wardrobeCategories'
import { WardrobeWearPreferenceControl } from './WardrobeWearPreferenceSheet'

interface ClosetDetailSummaryProps {
  item: WardrobeItem
  onRecommend: () => void
}

/** 실제 한 줄 너비를 넘는 이름만 펼칠 수 있게 한다. */
function ItemName({ name }: { name: string }) {
  const labelRef = useRef<HTMLSpanElement>(null)
  const [long, setLong] = useState(false)
  const [expanded, setExpanded] = useState(false)

  useLayoutEffect(() => {
    const text = labelRef.current
    if (!text) return
    const observer = new ResizeObserver(() => {
      const overflows = text.scrollWidth > text.clientWidth || text.scrollHeight > Math.ceil(parseFloat(getComputedStyle(text).lineHeight))
      setLong(overflows)
      if (!overflows) setExpanded(false)
    })
    observer.observe(text)
    return () => observer.disconnect()
  }, [long])

  const label = <span ref={labelRef} className={expanded ? 'w-full line-clamp-2 break-keep wrap-anywhere' : 'block w-full truncate'}>{name}</span>
  return (
    <h1 className="text-[24px] font-bold leading-tight tracking-[-0.04em] lg:text-3xl">
      {long ? (
        <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
          className={`flex w-full items-start overflow-hidden text-left transition-[height] duration-300 ease-out motion-reduce:transition-none ${expanded ? 'h-[2lh]' : 'h-[1lh]'}`}>
          {label}
        </button>
      ) : label}
    </h1>
  )
}

/** 옷의 이름, 탐색 가능한 기본 분류와 착용 기록을 사진 바로 다음에 보여준다. */
export function ClosetDetailSummary({ item, onRecommend }: ClosetDetailSummaryProps) {
  const navigate = useNavigate()
  const categories = getWardrobeItemCategories(item)
  const recentWear = item.lastWornAt
    ? (formatRecentWearLabel(item.lastWornAt) ?? '착용 기록 있음')
    : item.wearCount > 0 ? '착용 기록 있음' : '기록 없음'

  const searchSimilar = () => {
    const query = [item.subcategory, item.colorName].filter(Boolean).join(' ')
    navigate(`/closet?q=${encodeURIComponent(query)}`)
  }

  return (
    <section className="min-w-0 text-ink lg:col-start-2 lg:row-start-1 lg:pt-2" aria-label="옷 기본 정보">
      <ItemName key={item.name} name={item.name} />
      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted">
        <span className="break-words">{item.brandName || '브랜드 없음'}</span>
        {categories.length === 0 && <span>· 미분류</span>}
        {categories.map((category, index) => (
          <span key={category} className="inline-flex items-center gap-2">
            <span aria-hidden="true">·</span>
            <button type="button" aria-label={`${closetCategoryLabels[category]}${index === 0 ? ' · 대표' : ''}`} onClick={() => navigate(`/closet?category=${category}`)} className="min-h-11 hover:underline">
              {closetCategoryLabels[category]}{index === 0 && categories.length > 1 ? ' · 대표' : ''}
            </button>
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
        <button type="button" onClick={searchSimilar} className="inline-flex min-h-11 max-w-full items-center gap-2 text-left hover:underline">
          <span aria-hidden="true" className="size-3.5 shrink-0 rounded-full border border-line" style={{ backgroundColor: item.colorHex || 'transparent' }} />
          <span className="break-words">{item.classificationStatus === 'pending' ? 'AI 분류 대기' : [item.subcategory, item.colorDetailName ?? item.colorName].filter(Boolean).join(' · ')}</span>
        </button>
        {item.seasons.map((season) => (
          <span key={season} className="inline-flex items-center gap-2">
            <span aria-hidden="true">·</span>
            <button type="button" onClick={() => navigate(`/closet?season=${season}`)} className="min-h-11 hover:underline">{seasonLabels[season]}</button>
          </span>
        ))}
      </div>

      <dl className="mt-2 grid grid-cols-2 divide-x divide-line border-y border-line py-3">
        <div className="min-w-0 pl-3 pr-2">
          <dt className="text-xs text-muted">착용 횟수</dt>
          <dd className="mt-1 text-lg font-bold tabular-nums">{item.wearCount}회</dd>
        </div>
        <div className="min-w-0 pl-4 pr-2">
          <dt className="text-xs text-muted">최근 착용</dt>
          <dd className="mt-1 break-words text-base font-bold">{recentWear.replace(/ 착용$/, '').replace(/^최근 착용 · /, '')}</dd>
        </div>
      </dl>
      {item.wearAvoidanceReason && <WardrobeWearPreferenceControl item={item} onRecommend={onRecommend} />}
    </section>
  )
}
