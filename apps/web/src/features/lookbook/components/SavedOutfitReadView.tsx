import { CalendarDays, ChevronRight, Shirt, Thermometer } from 'lucide-react'
import type { ReactNode } from 'react'
import type { OutfitWardrobeItem } from '../types'
import type { OutfitWearSummary } from '../utils/outfitWearSummary'
import { formatWearDate } from '../../../utils/wearDate'
import { ClosetItemVisual } from '../../closet/components/ClosetItemVisual'
import { OutfitItemsBox } from './OutfitItemsBox'
import './SavedOutfitReadView.css'
import { outfitReadCategoryLabel } from './outfitSlots'

interface Props {
  name: string
  description: string
  items: OutfitWardrobeItem[]
  wearSummary?: OutfitWearSummary
  history?: ReactNode
  onOpenItem: (item: OutfitWardrobeItem, trigger: HTMLButtonElement) => void
}

/** 보기 모드에서는 실제 저장된 옷 사진을 한 장의 착장으로 펼치고, 아래에 착용 요약과 개별 옷 상세 진입점을 표시한다. */
export function SavedOutfitReadView({ name, description, items, wearSummary, history, onOpenItem }: Props) {
  const displayItems = [...items.filter(item => !item.isBaseLayer), ...items.filter(item => item.isBaseLayer)]
  return (
    <div className="mx-auto grid w-full max-w-xl gap-4 pb-4 md:max-w-3xl md:grid-cols-[1fr_1fr] md:items-start md:gap-8">
      <div className="overflow-hidden rounded-2xl bg-sage">
        <OutfitItemsBox outfitName={name} items={displayItems} className="saved-outfit-detail-flatlay aspect-[8/5] w-full !p-4 md:aspect-[4/5] md:!p-5" />
      </div>
      <div className="min-w-0">
        <h1 className="break-words text-2xl font-semibold leading-tight tracking-tight">{name}</h1>
        <p className="mt-1.5 text-sm leading-5 text-muted">{description}</p>
        <dl className="mt-3 grid grid-cols-2 divide-x divide-line rounded-xl border border-line bg-surface py-3">
          <div className="min-w-0 px-3">
            <dt className="flex items-center gap-1.5 text-xs text-muted"><CalendarDays size={14} aria-hidden="true" /> 마지막 착용</dt>
            <dd className="mt-1.5 break-words text-sm font-semibold">{wearSummary?.latestWornDate ? formatWearDate(wearSummary.latestWornDate) : wearSummary?.wornCount === 0 ? '기록 없음' : '—'}</dd>
          </div>
          <div className="min-w-0 px-3">
            <dt className="flex items-center gap-1.5 text-xs text-muted"><Shirt size={14} aria-hidden="true" /> 착용 횟수</dt>
            <dd className="mt-1.5 text-sm font-semibold tabular-nums">{wearSummary?.wornCount === undefined ? '—' : `${wearSummary.wornCount}회`}</dd>
          </div>
        </dl>
        {wearSummary?.temperatureLabel && <p className="mt-2 flex items-center gap-1.5 text-xs text-muted" title={wearSummary.temperatureTitle}><Thermometer size={13} aria-hidden="true" />{wearSummary.temperatureLabel}</p>}
        {wearSummary?.wornCount === 0 && wearSummary.label.startsWith('착용 예정') && <p className="mt-2 text-xs text-muted">{wearSummary.label}</p>}
        <section className="mt-4" aria-label="코디 구성">
          <h2 className="flex items-baseline gap-2 text-base font-semibold">코디 구성 <span className="text-xs font-normal text-muted">{items.length}벌</span></h2>
          {items.length ? <ul className="mt-2 divide-y divide-line border-y border-line">
            {displayItems.map(item => <li key={item.id}>
              <button type="button" onClick={event => onOpenItem(item, event.currentTarget)}
                aria-label={`${item.name} 상세정보 보기`}
                className="flex min-h-16 w-full items-center gap-3 py-2 text-left transition hover:bg-surface focus-visible:outline-2 focus-visible:outline-accent">
                <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface [&>span]:max-h-10 [&>span]:max-w-7 [&>svg]:max-h-9 [&>svg]:max-w-9 [&>img]:p-1"><ClosetItemVisual item={item} compact /></span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-sm font-semibold">{item.name}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs leading-5 text-muted">
                    <span>{outfitReadCategoryLabel(item)}</span>
                    {(item.colorDetailName || item.colorName) && <><span aria-hidden="true">·</span><span>{item.colorDetailName || item.colorName}</span></>}
                    {item.archivedAt && <span className="basis-full">옷장에서 삭제됨</span>}
                  </span>
                </span>
                <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
              </button>
            </li>)}
          </ul> : <p className="mt-3 text-sm text-muted">담긴 옷이 없어요.</p>}
        </section>
        {history}
      </div>
    </div>
  )
}
