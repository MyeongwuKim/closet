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

/** 옷 상세와 같은 순서로 착용 횟수와 날짜를 보여주고, 기록을 구성 목록 앞에 모은다. */
export function SavedOutfitReadView({ name, description, items, wearSummary, history, onOpenItem }: Props) {
  const displayItems = sortReadItems(items)
  return (
    <div className="mx-auto grid w-full max-w-xl gap-4 pb-4 md:max-w-3xl md:grid-cols-[1fr_1fr] md:items-start md:gap-8">
      <div className="overflow-hidden rounded-2xl bg-sage">
        <OutfitItemsBox outfitName={name} items={displayItems} className="saved-outfit-detail-flatlay aspect-[8/5] w-full !p-4 md:aspect-[4/5] md:!p-5" />
      </div>
      <div className="min-w-0">
        <h1 className="break-keep wrap-anywhere text-2xl font-bold leading-tight tracking-[-0.04em]">{name}</h1>
        <p className="mt-1 text-sm leading-5 text-muted">{description}</p>
        <section aria-label="착용 정보" className="mt-3 border-t border-line [&>details]:mt-0">
          <dl className="grid grid-cols-2 divide-x divide-line py-3">
            <div className="min-w-0 pl-3 pr-2">
              <dt className="flex items-center gap-1.5 text-xs text-muted"><Shirt size={14} aria-hidden="true" /> 착용 횟수</dt>
              <dd className="mt-1 text-base font-bold tabular-nums">{wearSummary?.wornCount === undefined ? '—' : `${wearSummary.wornCount}회`}</dd>
            </div>
            <div className="min-w-0 pl-4 pr-2">
              <dt className="flex items-center gap-1.5 text-xs text-muted"><CalendarDays size={14} aria-hidden="true" /> 최근 착용</dt>
              <dd className="mt-1 break-words text-base font-bold">{wearSummary?.latestWornDate ? formatWearDate(wearSummary.latestWornDate) : wearSummary?.wornCount === 0 ? '기록 없음' : '—'}</dd>
            </div>
          </dl>
          {wearSummary?.temperatureLabel && <p className="flex items-center gap-1.5 pb-3 pl-3 text-xs text-muted" title={wearSummary.temperatureTitle}><Thermometer size={14} aria-hidden="true" />{wearSummary.temperatureLabel}</p>}
          {wearSummary?.wornCount === 0 && wearSummary.label.startsWith('착용 예정') && <p className="pb-3 pl-3 text-xs text-muted">{wearSummary.label}</p>}
          {history}
        </section>
        <section className="mt-4" aria-label="코디 구성">
          <h2 className="text-base font-semibold">코디 구성</h2>
          <OutfitCompositionItems items={items} onOpenItem={onOpenItem} />
        </section>
      </div>
    </div>
  )
}


function sortReadItems(items: OutfitWardrobeItem[]) {
  return [...items.filter(item => !item.isBaseLayer), ...items.filter(item => item.isBaseLayer)]
}

/** 코디북 상세와 주간 편집 구성 보기에서 같은 옷 사진·이름·분류·삭제 상태를 표시한다. */
export function OutfitCompositionItems({ items, onOpenItem }: Pick<Props, 'items'> & Partial<Pick<Props, 'onOpenItem'>>) {
  if (!items.length) return <p className="mt-3 text-sm text-muted">담긴 옷이 없어요.</p>
  return <ul className="mt-2 divide-y divide-line border-y border-line">
    {sortReadItems(items).map((item, index) => {
      const content = <>
        <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface [&>span]:max-h-10 [&>span]:max-w-7 [&>svg]:max-h-9 [&>svg]:max-w-9 [&>img]:p-1"><ClosetItemVisual item={item} compact /></span>
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm font-semibold">{item.name}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs leading-5 text-muted">
            <span>{outfitReadCategoryLabel(item)}</span>
            {(item.colorDetailName || item.colorName) && <><span aria-hidden="true">·</span><span>{item.colorDetailName || item.colorName}</span></>}
            {item.archivedAt && <span className="basis-full">옷장에서 삭제됨</span>}
          </span>
        </span>
      </>
      const rowClass = 'flex min-h-16 w-full items-center gap-3 py-2 text-left'
      return <li key={`${item.id}-${index}`}>
        {onOpenItem ? <button type="button" onClick={event => onOpenItem(item, event.currentTarget)}
          aria-label={`${item.name} 상세정보 보기`}
          className={`${rowClass} transition hover:bg-surface focus-visible:outline-2 focus-visible:outline-accent`}>
          {content}<ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
        </button> : <div className={rowClass}>{content}</div>}
      </li>
    })}
  </ul>
}
