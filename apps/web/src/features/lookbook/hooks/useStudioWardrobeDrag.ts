import { animate } from 'motion/react'
import { useCallback, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'

/** 빠른 선택의 상단을 접힌 위치로 삼고, 손을 놓아 전환이 끝난 뒤에만 실제 대화상자 상태를 바꾼다. */
export function useStudioWardrobeDrag(expanded: boolean, enabled: boolean, onChange: (open: boolean) => void) {
  const dialog = useRef<HTMLElement>(null)
  const quick = useRef<HTMLElement>(null)
  const [preview, setPreview] = useState(false)
  const commit = useEffectEvent(onChange)
  const offset = useRef(0)
  const travel = useRef(0)
  const paint = useCallback((y: number) => {
    offset.current = y
    const sheet = dialog.current
    if (!sheet) return
    sheet.style.transform = `translateY(${y}px)`
    const radius = Math.min(22, y / 3)
    sheet.style.borderRadius = `${radius}px ${radius}px 0 0`
  }, [])
  useLayoutEffect(() => {
    if (preview) paint(offset.current)
  }, [paint, preview])

  useLayoutEffect(() => {
    if (!enabled) return
    const root = expanded ? dialog.current : quick.current
    if (!root) return
    const grid = root.querySelector<HTMLElement>('.studio-wardrobe-grid')
    const body = root.querySelector<HTMLElement>('.studio-wardrobe-body')
    let start: { x: number, y: number, time: number } | undefined
    let dragging = false
    let suppressClick = false
    let animation: ReturnType<typeof animate> | undefined
    let velocity = 0

    function begin(point: Touch | PointerEvent, target: EventTarget | null) {
      if (animation || start) return
      suppressClick = false
      if (!(target instanceof Element) || target.closest('input')) return
      if (!target.closest('.studio-quick-heading, .studio-wardrobe-heading, .studio-wardrobe-grid')) return
      if ((grid?.scrollTop ?? 0) > 0 || (body?.scrollTop ?? 0) > 0) return
      travel.current = quick.current?.getBoundingClientRect().top ?? 0
      if (travel.current < 1) return
      start = { x: point.clientX, y: point.clientY, time: performance.now() }
      velocity = 0
    }

    function move(point: Touch | PointerEvent, event: Event) {
      if (!start) return
      const dy = point.clientY - start.y
      if (!dragging) {
        if (Math.abs(dy) < 6) return
        // 목록을 위로 스크롤하기 시작한 손가락은 끝까지 브라우저가 처리한다.
        if (!event.cancelable || Math.abs(point.clientX - start.x) > Math.abs(dy) || (expanded ? dy < 0 : dy > 0)) {
          start = undefined
          return
        }
        dragging = suppressClick = true
        offset.current = expanded ? 0 : travel.current
        setPreview(true)
      }
      if (event.cancelable) event.preventDefault()
      const now = performance.now()
      const y = Math.max(0, Math.min(travel.current, (expanded ? 0 : travel.current) + dy))
      velocity = (y - offset.current) / Math.max(1, now - start.time)
      start.time = now
      paint(y)
    }

    function finish(cancel = false) {
      if (!start) return
      const speed = performance.now() - start.time < 90 ? velocity * (expanded ? 1 : -1) : 0
      start = undefined
      if (!dragging) return
      dragging = false
      const distance = expanded ? offset.current : travel.current - offset.current
      const flip = !cancel && (distance >= Math.min(120, travel.current * .22) || (distance >= 36 && speed >= .65))
      const open = flip ? !expanded : expanded
      const end = open ? 0 : travel.current
      function done() {
        animation = undefined
        setPreview(false)
        if (flip) commit(open)
      }
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || offset.current === end) {
        paint(end)
        done()
      } else {
        animation = animate(offset.current, end, { duration: .22, ease: [.22, 1, .36, 1], onUpdate: paint, onComplete: done })
      }
    }

    const controller = new AbortController()
    const { signal } = controller
    root.addEventListener('touchstart', e => e.touches.length === 1 ? begin(e.touches[0], e.target) : finish(true), { signal })
    root.addEventListener('touchmove', e => {
      if (e.touches.length === 1) move(e.touches[0], e)
    }, { signal, passive: false })
    root.addEventListener('touchend', () => finish(), { signal })
    root.addEventListener('touchcancel', () => finish(true), { signal })
    root.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button === 0 && !grid?.contains(e.target as Node)) begin(e, e.target)
    }, { signal })
    window.addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse' && e.buttons === 1) move(e, e)
    }, { signal })
    window.addEventListener('pointerup', e => { if (e.pointerType === 'mouse') finish() }, { signal })
    window.addEventListener('blur', () => finish(true), { signal })
    root.addEventListener('click', e => {
      if (suppressClick && e.detail) {
        e.preventDefault()
        e.stopPropagation()
        suppressClick = false
      }
    }, { capture: true, signal })
    return () => {
      controller.abort()
      animation?.stop()
      if (expanded) paint(0)
      setPreview(false)
    }
  }, [enabled, expanded, paint])
  return { quick, preview, dialog }
}
