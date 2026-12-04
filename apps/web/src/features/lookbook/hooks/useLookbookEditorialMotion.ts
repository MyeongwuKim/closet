import { useCallback, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'

interface EditorialMotionOptions {
  activeId: string
  previousId?: string
  nextId?: string
  isCovered: boolean
  onActiveChange: (id: string) => void
  onNextBoundary: () => void
}

interface SwipeGesture {
  pointerId: number
  x: number
  y: number
  startedAt: number
  direction: -1 | 0 | 1
  progress: number
  captured: boolean
}

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * 현재 착장과 양옆 착장의 위치를 실제 손가락 움직임에 맞춘다.
 * 사진과 캡션 이동량은 CSS 변수로 나누며, 이동 중 React 렌더링 대신 합성 변환만 갱신한다.
 * 새 착장 ID는 이동을 마친 뒤 부모에 전달하므로 취소한 드래그나 데이터 추가 조회는 선택을 바꾸지 않는다.
 */
export function useLookbookEditorialMotion({
  activeId, previousId, nextId, isCovered, onActiveChange, onNextBoundary,
}: EditorialMotionOptions) {
  const stageRef = useRef<HTMLDivElement>(null)
  const gesture = useRef<SwipeGesture | null>(null)
  const frame = useRef(0)
  const drag = useRef(0)
  const busy = useRef(false)
  const neighbors = useRef({ previousId, nextId })
  const [idleVersion, setIdleVersion] = useState(0)

  /** 드래그 이동량은 화면 폭 비율이며 사진·캡션에는 서로 다른 비율의 역방향 이동을 적용한다. */
  const draw = useCallback((progress: number) => {
    drag.current = progress
    const style = stageRef.current?.style
    if (!style) return
    style.setProperty('--editorial-drag', `${progress * 100}%`)
    style.setProperty('--editorial-image-drag', `${-progress * 14}%`)
    style.setProperty('--editorial-caption-drag', `${-progress * 10}%`)
    style.setProperty('--editorial-caption-current', String(Math.max(0, 1 - Math.abs(progress) * 1.3)))
    style.setProperty('--editorial-caption-next', String(Math.min(1, Math.max(0, -progress * 1.5))))
    style.setProperty('--editorial-caption-previous', String(Math.min(1, Math.max(0, progress * 1.5))))
  }, [])

  const reset = useCallback(() => {
    cancelAnimationFrame(frame.current)
    frame.current = 0
    gesture.current = null
    busy.current = false
    stageRef.current?.removeAttribute('data-moving')
    draw(0)
  }, [draw])

  // 새 페이지가 드래그 도중 도착해도 이동 의도는 유지한다. 선택 ID가 바뀔 때만 화면 배치를 초기화한다.
  useLayoutEffect(() => {
    neighbors.current = { previousId, nextId }
  }, [previousId, nextId])

  useLayoutEffect(() => {
    reset()
    return reset
  }, [activeId, isCovered, reset])

  /** 넘기거나 원래 위치로 복귀할 때 현재 드래그 위치부터 남은 거리만 움직인다. */
  const settle = (goal: number, targetId?: string) => {
    if (busy.current) return
    busy.current = true
    stageRef.current?.setAttribute('data-moving', 'true')
    const start = drag.current
    const finish = () => {
      frame.current = 0
      if (targetId && (neighbors.current.previousId === targetId || neighbors.current.nextId === targetId)) {
        onActiveChange(targetId)
        // 부모의 선택 ID가 바뀌는 layout effect에서 좌표를 초기화한다.
      } else {
        reset()
        // 복귀 모션 도중 추가 조회가 도착했으면 이제 부모의 보류된 다음 이동을 실행할 수 있다.
        setIdleVersion((value) => value + 1)
      }
    }
    if (prefersReducedMotion() || Math.abs(goal - start) < .001) {
      finish()
      return
    }
    const startedAt = performance.now()
    const duration = Math.max(110, 330 * Math.abs(goal - start))
    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - startedAt) / duration)
      draw(start + (goal - start) * (1 - (1 - elapsed) ** 3))
      if (elapsed < 1) frame.current = requestAnimationFrame(tick)
      else finish()
    }
    frame.current = requestAnimationFrame(tick)
  }

  /** 버튼과 키보드도 드래그와 같은 좌우 전환을 사용하며 마지막 착장에서는 다음 조회를 요청한다. */
  const move = (direction: -1 | 1) => {
    if (isCovered || busy.current || gesture.current) return
    const target = direction === 1 ? nextId : previousId
    if (target) settle(-direction, target)
    else if (direction === 1) onNextBoundary()
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (isCovered || busy.current || !event.isPrimary || event.button !== 0) return
    gesture.current = {
      pointerId: event.pointerId, x: event.clientX, y: event.clientY,
      startedAt: performance.now(), direction: 0, progress: 0, captured: false,
    }
    // 요소 밖에서 놓아도 드래그 상태가 남지 않게 캡처한다. touch-action은 세로 스크롤을 허용한다.
    event.currentTarget.setPointerCapture(event.pointerId)
    gesture.current.captured = true
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const current = gesture.current
    if (!current || current.pointerId !== event.pointerId || busy.current) return
    const dx = event.clientX - current.x
    const dy = event.clientY - current.y
    if (!current.direction) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) * 1.15) return
      current.direction = dx < 0 ? 1 : -1
      stageRef.current?.setAttribute('data-moving', 'true')
    }
    current.progress = Math.max(0, Math.min(1, -current.direction * dx / Math.max(event.currentTarget.clientWidth, 1)))
    const hasNeighbor = current.direction === 1 ? Boolean(nextId) : Boolean(previousId)
    if (!prefersReducedMotion()) {
      draw(-current.direction * current.progress * (hasNeighbor ? 1 : .14))
    }
  }

  const endPointer = (event: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const current = gesture.current
    if (!current || current.pointerId !== event.pointerId) return
    gesture.current = null
    if (current.captured && event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (!current.direction) { reset(); return }
    const distance = Math.max(0, -current.direction * (event.clientX - current.x))
    const velocity = distance / Math.max(1, performance.now() - current.startedAt)
    const shouldMove = !cancelled && (current.progress >= .21 || (distance >= 28 && velocity > .45))
    const target = current.direction === 1 ? nextId : previousId
    if (shouldMove && target) settle(-current.direction, target)
    else {
      // 빈 다음 칸으로 넘길 의도를 응답 전 기록한다. 되돌아오는 모션이 끝나기 전 추가 결과가 와도 잃지 않는다.
      if (shouldMove && current.direction === 1) onNextBoundary()
      settle(0)
    }
  }

  return {
    stageRef,
    move,
    idleVersion,
    isMoving: () => busy.current || Boolean(gesture.current?.direction),
    onPointerDown,
    onPointerMove,
    onPointerUp: (event: PointerEvent<HTMLDivElement>) => endPointer(event, false),
    onPointerCancel: (event: PointerEvent<HTMLDivElement>) => endPointer(event, true),
    onLostPointerCapture: (event: PointerEvent<HTMLDivElement>) => endPointer(event, true),
  }
}
