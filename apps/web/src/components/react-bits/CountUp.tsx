// React Bits by David Haz — count-mode reference: https://github.com/DavidHDev/react-bits/tree/main/src/ts-tailwind/TextAnimations/CountUp
// MIT + Commons Clause; see LICENSE.md. Adapted to integer statistics, with a stable accessible value.
import { animate, useReducedMotion } from 'motion/react'
import { useLayoutEffect, useRef } from 'react'

/** 처음 표시되거나 값이 변경될 때 현재 숫자에서 목표 정수까지 짧게 전환한다. 보조 기술에는 확정값만 제공한다. */
export function CountUp({ value, active = true }: { value: number; active?: boolean }) {
  const textRef = useRef<HTMLSpanElement>(null)
  const current = useRef(0)
  const reduceMotion = useReducedMotion()
  const formatted = value.toLocaleString('ko-KR')

  useLayoutEffect(() => {
    const node = textRef.current
    if (!node || !active) return
    const render = (next: number) => {
      current.current = next
      node.textContent = Math.round(next).toLocaleString('ko-KR')
    }
    if (reduceMotion || current.current === value) {
      render(value)
      return
    }
    render(current.current)
    const controls = animate(current.current, value, { duration: 0.7, ease: [0.22, 1, 0.36, 1], onUpdate: render, onComplete: () => render(value) })
    return () => controls.stop()
  }, [active, reduceMotion, value])

  return <span className="tabular-nums"><span ref={textRef} aria-hidden="true" className="statistics-count-value">{formatted}</span><span className="sr-only">{formatted}</span></span>
}
