import { useCallback, useLayoutEffect, useRef, useState } from 'react'

type ViewMode = 'gallery' | 'list'

interface ViewSnapshot {
  positions: Map<string, DOMRect>
  focusedId: string
}

const MOTION_ID = 'planner-picker-view-transition'
const MAX_VISIBLE_CARDS = 12
const EASING = 'cubic-bezier(.22,1,.36,1)'

function visibleCards(root: HTMLElement, scrollArea: HTMLElement | null) {
  const viewport = scrollArea?.getBoundingClientRect()
  const top = Math.max(0, viewport?.top ?? 0)
  const bottom = Math.min(window.innerHeight, viewport?.bottom ?? window.innerHeight)
  const cards: Array<{ element: HTMLElement; rect: DOMRect; id: string }> = []
  for (const element of root.querySelectorAll<HTMLElement>('[data-picker-outfit-id]')) {
    const rect = element.getBoundingClientRect()
    if (rect.bottom <= top || rect.top >= bottom || rect.width <= 0 || rect.height <= 0) continue
    const id = element.dataset.pickerOutfitId
    if (id) cards.push({ element, rect, id })
    if (cards.length >= MAX_VISIBLE_CARDS) break
  }
  return cards
}

/**
 * 갤러리와 목록을 전환할 때 같은 코디의 실제 이전 위치에서 새 배치까지 이동한다.
 * 선택·필터·저장은 부모에 맡기고, 보기 전환과 스크롤 복구에만 관여한다.
 */
export function usePlannerOutfitViewMotion(focusedId: string) {
  const [mode, setMode] = useState<ViewMode>('gallery')
  const rootRef = useRef<HTMLElement>(null)
  const pending = useRef<ViewSnapshot | null>(null)
  const galleryScrollTop = useRef(0)
  const animations = useRef<Animation[]>([])

  const cancelAnimations = useCallback(() => {
    animations.current.forEach((animation) => animation.cancel())
    animations.current = []
  }, [])

  /** 새 레이아웃이 렌더링되기 전에 이전 화면의 실제 카드 좌표를 기록한다. */
  const toggleMode = () => {
    cancelAnimations()
    const root = rootRef.current
    if (!root) return
    const scrollArea = root.closest<HTMLElement>('[data-planner-picker-scroll]')
    if (mode === 'gallery') galleryScrollTop.current = scrollArea?.scrollTop ?? 0
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    pending.current = {
      focusedId,
      positions: new Map(reduced ? [] : visibleCards(root, scrollArea).map(({ id, rect }) => [id, rect])),
    }
    setMode(mode === 'gallery' ? 'list' : 'gallery')
  }

  useLayoutEffect(() => {
    const snapshot = pending.current
    pending.current = null
    const root = rootRef.current
    if (!root || !snapshot) return

    const scrollArea = root.closest<HTMLElement>('[data-planner-picker-scroll]')
    const selected = root.querySelector<HTMLElement>('[data-picker-focused="true"]')
    // 먼 코디에서 목록을 열어도 방금 보던 코디를 잃지 않고, 돌아갈 때는 갤러리의 스크롤을 복원한다.
    if (mode === 'list') selected?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
    else if (scrollArea) scrollArea.scrollTop = galleryScrollTop.current

    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (preference.matches || typeof root.animate !== 'function' || snapshot.focusedId !== focusedId) return

    // 갤러리의 중심/측면 카드 transform을 그대로 보존한 채, 같은 코디는 이전 위치에서 FLIP으로 이동한다.
    for (const [index, { element, rect, id }] of visibleCards(root, scrollArea).entries()) {
      const before = snapshot.positions.get(id)
      const isFocused = id === focusedId
      const style = getComputedStyle(element)
      const base = style.transform === 'none' ? '' : style.transform
      const opacity = Number(style.opacity)
      const dx = before ? before.left + before.width / 2 - rect.left - rect.width / 2 : 0
      const dy = before ? before.top + before.height / 2 - rect.top - rect.height / 2 : 0
      const reusable = Boolean(before && Math.abs(dx) < window.innerWidth * 1.4 && Math.abs(dy) < window.innerHeight)
      const scaleX = before && reusable ? before.width / rect.width : .96
      const scaleY = before && reusable ? before.height / rect.height : .96
      const transform = reusable ? `translate(${dx}px, ${dy}px) ${base} scale(${scaleX}, ${scaleY})`
        : `translateY(14px) ${base} scale(.96)`
      const animation = element.animate([
        { transform, opacity: reusable && isFocused ? opacity : opacity * .25 },
        { transform: base || 'none', opacity },
      ], {
        duration: isFocused ? 360 : 280,
        delay: isFocused || reusable ? 0 : Math.min(index, 5) * 22,
        easing: EASING,
        fill: 'backwards',
      })
      animation.id = MOTION_ID
      animations.current.push(animation)
    }

    const onPreferenceChange = (event: MediaQueryListEvent) => { if (event.matches) cancelAnimations() }
    preference.addEventListener('change', onPreferenceChange)
    return () => {
      preference.removeEventListener('change', onPreferenceChange)
      cancelAnimations()
    }
  }, [mode, focusedId, cancelAnimations])

  return { mode, rootRef, toggleMode }
}
