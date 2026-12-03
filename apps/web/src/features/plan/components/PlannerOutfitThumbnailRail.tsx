import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { ChevronsLeft, ChevronsRight } from 'lucide-react'
import type { WardrobeItem } from '@closet/types'
import { ClosetItemVisual } from '../../closet/components/ClosetItemVisual'
import type { SavedOutfit } from '../../lookbook/types'
import { getSavedOutfitItems } from '../../lookbook/utils/savedOutfitItems'

interface Props {
  outfits: SavedOutfit[]
  items: WardrobeItem[]
  focusedId: string
  index: number
  disabled: boolean
  onFocus: (id: string) => void
}

/** 썸네일만 좌우로 탐색한다. 코디를 누른 경우에만 중앙 착장이 바뀌고, 갤러리에서 고른 코디는 목록의 보이는 범위로 이동한다. */
export function PlannerOutfitThumbnailRail({ outfits, items, focusedId, index, disabled, onFocus }: Props) {
  const railId = useId()
  const railRef = useRef<HTMLDivElement>(null)
  const selectedRef = useRef<HTMLButtonElement>(null)
  const [edges, setEdges] = useState({ previous: false, next: false })

  const updateEdges = useCallback(() => {
    const rail = railRef.current
    if (!rail) return
    const previous = rail.scrollLeft > 1
    const next = rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 1
    setEdges((current) => current.previous === previous && current.next === next ? current : { previous, next })
  }, [])

  useEffect(() => {
    const rail = railRef.current
    if (!rail) return
    const observer = new ResizeObserver(updateEdges)
    observer.observe(rail)
    const frame = requestAnimationFrame(updateEdges)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [outfits.length, updateEdges])

  // 필터·정렬 또는 중앙 갤러리 선택이 바뀔 때 활성 썸네일만 가로 방향으로 맞춘다.
  useEffect(() => {
    const rail = railRef.current
    const thumb = selectedRef.current
    if (!rail || !thumb) return
    const frame = requestAnimationFrame(() => {
      const rect = thumb.getBoundingClientRect()
      const bounds = rail.getBoundingClientRect()
      if (rect.left < bounds.left) rail.scrollLeft += rect.left - bounds.left
      else if (rect.right > bounds.right) rail.scrollLeft += rect.right - bounds.right
      updateEdges()
    })
    return () => cancelAnimationFrame(frame)
  }, [focusedId, index, updateEdges])

  const scrollRail = (direction: -1 | 1) => {
    const rail = railRef.current
    if (!rail) return
    rail.scrollBy({
      left: direction * rail.clientWidth,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }

  return (
    <div className="planner-picker-index">
      <div className="planner-picker-index-heading">
        <div className="planner-picker-index-title">
          <strong>다른 코디 바로 보기</strong>
          <span aria-live="polite">{index + 1} / {outfits.length}</span>
        </div>
        <div className="planner-picker-index-navigation">
          <button type="button" aria-label="썸네일 왼쪽으로 이동" aria-controls={railId} disabled={disabled || !edges.previous}
            onClick={() => scrollRail(-1)}><ChevronsLeft size={19} aria-hidden="true" /></button>
          <button type="button" aria-label="썸네일 오른쪽으로 이동" aria-controls={railId} disabled={disabled || !edges.next}
            onClick={() => scrollRail(1)}><ChevronsRight size={19} aria-hidden="true" /></button>
        </div>
      </div>
      <div id={railId} ref={railRef} className="planner-picker-thumbnails" role="group" aria-label="코디 썸네일" onScroll={updateEdges}>
        {outfits.map((outfit) => (
          <button key={outfit.id} ref={outfit.id === focusedId ? selectedRef : undefined} type="button"
            className="planner-picker-thumb" aria-label={outfit.name} aria-pressed={outfit.id === focusedId}
            disabled={disabled} onClick={() => onFocus(outfit.id)}>
            <span className="planner-picker-thumb-visual">
              {outfit.previewImageUrl ? <img src={outfit.previewImageUrl} alt="" loading="lazy" /> :
                getSavedOutfitItems(outfit, items).slice(0, 2).map((item) => <span key={item.id}><ClosetItemVisual item={item} compact /></span>)}
            </span>
            <strong title={outfit.name}>{outfit.name}</strong>
          </button>
        ))}
      </div>
    </div>
  )
}
