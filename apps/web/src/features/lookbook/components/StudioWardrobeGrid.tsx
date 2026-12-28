import { Check, Grid2X2, Grid3X3 } from 'lucide-react'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import type { WardrobeItem } from '@closet/types'
import { formatRecentWearLabel } from '../../../utils/wearDate'
import { getKoreaPlannerToday } from '../../plan/utils/plannerWear'
import { ClosetItemVisual } from '../../closet/components/ClosetItemVisual'

export interface StudioCards {
  items: WardrobeItem[]
  onPick: (item: WardrobeItem) => void
  selectedIds?: string[]
  disabledIds?: string[]
  actionLabel?: '추가' | '바꾸기'
}

/** 빠른 담기와 전체 목록은 동일한 후보와 선택 제한을 쓴다. 여러 벌을 고르는 경우에만 선택 순서를 붙인다. */
export function StudioCards({ items, onPick, selectedIds, disabledIds, actionLabel, compact }: StudioCards & { compact?: boolean }) {
  const today = getKoreaPlannerToday()
  return items.map(item => {
    const index = selectedIds?.indexOf(item.id) ?? -1
    const label = selectedIds ? item.name : actionLabel === '바꾸기' ? item.name + ' 아이템으로 바꾸기'
      : compact ? item.name + ' 빠르게 담기' : item.name + ' 코디에 추가'
    return <button key={item.id} type="button" className="studio-garment" aria-label={label}
      disabled={disabledIds?.includes(item.id)} aria-pressed={selectedIds ? index >= 0 : undefined} onClick={() => onPick(item)}>
      <span className="studio-garment-photo">
        <ClosetItemVisual item={item} compact={compact} />
        {index >= 0 && <span><Check size={13} aria-hidden="true" />{index + 1}</span>}
      </span>
      <strong className="block truncate">{item.name}</strong>
      {!compact && <small className="block truncate"><i style={{ backgroundColor: item.colorHex }} />{item.colorDetailName || item.colorName}</small>}
      {!compact && item.lastWornAt && <small className="block truncate">{formatRecentWearLabel(item.lastWornAt, today)}</small>}
    </button>
  })
}

function positions(grid: HTMLElement) {
  return new Map(Array.from(grid.querySelectorAll<HTMLElement>('.studio-garment'), item => [item, item.getBoundingClientRect()]))
}

/** 열 수를 바꿀 때 첫 번째 보이던 옷이 화면에 남도록 스크롤을 보정하고 기존 카드만 새 위치로 이동한다. */
export function StudioWardrobeGrid({ empty, columns, setColumns, ...cards }: StudioCards & {
  empty: ReactNode
  columns: number
  setColumns: (columns: number) => void
}) {
  const gridRef = useRef<HTMLDivElement>(null)
  const previous = useRef<ReturnType<typeof positions> | null>(null)
  const first = useRef(cards.selectedIds?.[0])
  useLayoutEffect(() => {
    const grid = gridRef.current
    const before = previous.current
    previous.current = null
    if (!grid) return
    if (!before) {
      const selected = grid.querySelector<HTMLElement>('[aria-pressed="true"]')
      if (first.current && selected) selected.scrollIntoView({ block: 'center', behavior: 'instant' })
      return
    }
    const bounds = grid.getBoundingClientRect()
    const anchor = [...before].find(([, rect]) => rect.bottom > bounds.top)
    if (anchor && grid.scrollTop > 0) grid.scrollTop += anchor[0].getBoundingClientRect().top - anchor[1].top
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    for (const [item, rect] of positions(grid)) {
      const old = before.get(item)
      if (!old || !rect.width || !rect.height || Math.min(old.top, rect.top) > bounds.bottom || Math.max(old.bottom, rect.bottom) < bounds.top) continue
      item.animate([
        { transform: `translate(${old.left - rect.left}px, ${old.top - rect.top}px) scale(${old.width / rect.width}, ${old.height / rect.height})` },
        { transform: 'none' },
      ], { duration: 275, easing: 'cubic-bezier(.22, 1, .36, 1)' })
    }
  }, [columns])

  return <>
    <div className="studio-grid-heading">
      <span aria-live="polite">내 옷장 <b>{cards.items.length}개</b></span>
      <div role="group" aria-label="그리드 보기" data-cols={columns}>
        {[3, 2].map(n => <button type="button" key={n} aria-label={n + '열 보기'} aria-pressed={columns === n}
          onClick={() => {
            if (!gridRef.current || columns === n) return
            previous.current = positions(gridRef.current)
            for (const element of previous.current.keys()) element.getAnimations().forEach(animation => animation.cancel())
            setColumns(n)
          }}>
          {n === 3 ? <Grid3X3 size={19} /> : <Grid2X2 size={19} />}
        </button>)}
      </div>
    </div>
    <div className="studio-wardrobe-grid" ref={gridRef} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {empty || <StudioCards {...cards} />}
    </div>
  </>
}
