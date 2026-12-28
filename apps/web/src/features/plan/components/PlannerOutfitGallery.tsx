import { useRef } from 'react'
import { Check, ChevronLeft, ChevronRight, GalleryHorizontal, Grid2X2 } from 'lucide-react'
import type { WardrobeItem } from '@closet/types'
import { formatSeasonLabels } from '../../../constants/seasons'
import { getOutfitStyleLabel } from '../../../constants/styleOptions'
import { OutfitCardVisual } from '../../lookbook/components/OutfitCardVisual'
import { OutfitWearStatus } from '../../lookbook/components/OutfitWearStatus'
import type { OutfitWearSummary } from '../../lookbook/hooks/useOutfitWearSummaries'
import type { SavedOutfit } from '../../lookbook/types'
import { PlannerOutfitThumbnailRail } from './PlannerOutfitThumbnailRail'
import { usePlannerOutfitViewMotion } from '../hooks/usePlannerOutfitViewMotion'
import './PlannerOutfitGallery.css'

interface PlannerOutfitGalleryProps {
  outfits: SavedOutfit[]
  items: WardrobeItem[]
  focusedId: string
  onFocus: (id: string) => void
  isAssigned: (outfit: SavedOutfit) => boolean
  wearSummaries: Map<string, OutfitWearSummary>
  disabled: boolean
}

/** 날짜에 담을 후보를 사진 중심으로 비교한다. 탐색과 날짜 배정은 별개이며 부모의 확인 버튼만 실제 저장을 실행한다. */
export function PlannerOutfitGallery({ outfits, items, focusedId, onFocus, isAssigned, wearSummaries, disabled }: PlannerOutfitGalleryProps) {
  const { mode, rootRef, toggleMode } = usePlannerOutfitViewMotion(focusedId)
  const gestureStart = useRef<{ x: number; y: number } | null>(null)
  const index = Math.max(0, outfits.findIndex((outfit) => outfit.id === focusedId))
  const focused = outfits[index]
  const move = (offset: number) => {
    if (disabled || outfits.length < 2) return
    const next = Math.max(0, Math.min(outfits.length - 1, index + offset))
    onFocus(outfits[next].id)
  }
  if (!focused) return null
  // 후보가 하나면 같은 옷을 썸네일로 반복하지 않고 표지에서 바로 선택한다.
  const single = outfits.length === 1
  const Cover = single ? 'button' : 'article'

  const caption = (outfit: SavedOutfit, number: number, showNumber = false) => (
    <div className="planner-picker-caption">
      {showNumber && <span className="planner-picker-look-number">LOOK {String(number + 1).padStart(2, '0')}</span>}
      <strong>{outfit.name}</strong>
      <span className="planner-picker-caption-meta">{[getOutfitStyleLabel(outfit.style), formatSeasonLabels(outfit.seasons), `${outfit.layers.length}벌`].filter(Boolean).join(' · ')}</span>
      <OutfitWearStatus summary={wearSummaries.get(outfit.id)} compact />
      {isAssigned(outfit) && <span className="planner-picker-assigned"><Check size={12} aria-hidden="true" /> 이 날짜에 담긴 코디</span>}
    </div>
  )

  return (
    <section ref={rootRef} className="planner-picker-gallery" data-view={mode} aria-label="코디 탐색">
      <div className="planner-picker-gallery-toolbar">
        <span><strong>모아둔 코디</strong> <span className="text-muted">{outfits.length}개</span></span>
        <button type="button" className="planner-picker-mode-button" disabled={disabled}
          onClick={toggleMode}>
          {mode === 'gallery' ? <Grid2X2 size={17} aria-hidden="true" /> : <GalleryHorizontal size={17} aria-hidden="true" />}
          {mode === 'gallery' ? '목록 보기' : '갤러리 보기'}
        </button>
      </div>
      {mode === 'gallery' ? <>
        <div className="planner-picker-track" aria-label="착장 갤러리"
          onPointerDown={(event) => { if (event.isPrimary && event.button === 0 && !(event.target instanceof Element && event.target.closest('button'))) gestureStart.current = { x: event.clientX, y: event.clientY } }}
          onPointerUp={(event) => {
            const start = gestureStart.current
            gestureStart.current = null
            if (!start) return
            const dx = event.clientX - start.x
            const dy = event.clientY - start.y
            if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.3) move(dx < 0 ? 1 : -1)
          }}
          onPointerCancel={() => { gestureStart.current = null }}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
            event.preventDefault()
            move(event.key === 'ArrowLeft' ? -1 : 1)
          }}>
          <div className="planner-picker-cards">
            {[-1, 0, 1].map((offset) => {
              const outfit = outfits[index + offset]
              if (!outfit) return null
              return <Cover key={outfit.id}
                {...(single ? { type: 'button' as const, 'aria-label': outfit.name, 'aria-pressed': true, disabled, onClick: () => onFocus(outfit.id) } : {})}
                className="planner-picker-cover text-left" data-picker-outfit-id={outfit.id} data-picker-focused={offset === 0 ? true : undefined}
                data-position={offset === 0 ? 'center' : offset < 0 ? 'previous' : 'next'} aria-hidden={offset !== 0 || undefined}>
                <OutfitCardVisual outfit={outfit} items={items} className="planner-picker-cover-visual aspect-[4/5]" />
                {caption(outfit, index + offset, true)}
              </Cover>
            })}
          </div>
          {!single && <button type="button" className="planner-picker-arrow previous" aria-label="이전 코디" disabled={disabled || index === 0} onClick={() => move(-1)}><ChevronLeft size={19} aria-hidden="true" /></button>}
          {!single && <button type="button" className="planner-picker-arrow next" aria-label="다음 코디" disabled={disabled || index === outfits.length - 1} onClick={() => move(1)}><ChevronRight size={19} aria-hidden="true" /></button>}
        </div>
        {!single && <PlannerOutfitThumbnailRail outfits={outfits} items={items} focusedId={focused.id} index={index} disabled={disabled} onFocus={onFocus} />}
      </> : (
        <div className="planner-picker-list" aria-label="코디 목록">
          {outfits.map((outfit, number) => <button type="button" key={outfit.id} className="planner-picker-list-card"
            data-picker-outfit-id={outfit.id} data-picker-focused={outfit.id === focused.id ? true : undefined}
            aria-pressed={outfit.id === focused.id} disabled={disabled} onClick={() => onFocus(outfit.id)}>
            <OutfitCardVisual outfit={outfit} items={items} className="planner-picker-list-visual aspect-[4/5]" />
            {outfit.id === focused.id && <span className="planner-picker-check"><Check size={15} aria-hidden="true" /></span>}
            {caption(outfit, number)}
          </button>)}
        </div>
      )}
    </section>
  )
}
