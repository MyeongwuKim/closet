import { useLayoutEffect, useRef, type ReactNode } from 'react'

interface CatalogMasonryGridProps {
  className: string
  itemIdAttribute: string
  /** 현재 그리드의 반응형 열 개수를 읽는 CSS 속성. */
  columnProperty?: string
  children: ReactNode
  /** 실제로 준비된 필터 결과를 구분한다. 추가 조회·선택만 바뀌면 다시 등장시키지 않는다. */
  resultKey: string
  seasonKey: string
  isPending: boolean
  /** 종류 전환이 목록 전체의 모션을 담당 중이면 카드 모션은 생략한다. */
  animate?: boolean
}

type CardPosition = { x: number; y: number }
interface CommittedLayout {
  resultKey: string
  seasonKey: string
  positions: Map<string, CardPosition>
}

/** 조회 순서대로 각 카드를 가장 짧은 열에 넣는다. 계절이 바뀌면 이전 결과에도 있던 카드는 이전 칸에서 이동하고 새 카드만 들어온다. */
export function CatalogMasonryGrid({ children, resultKey, seasonKey, isPending, animate = true, className, itemIdAttribute, columnProperty = '--catalog-masonry-columns' }: CatalogMasonryGridProps) {
  const gridRef = useRef<HTMLDivElement>(null)
  const committed = useRef<CommittedLayout | null>(null)
  const animations = useRef<Animation[]>([])

  useLayoutEffect(() => () => {
    animations.current.forEach((animation) => animation.cancel())
  }, [])

  useLayoutEffect(() => {
    const grid = gridRef.current
    if (!grid) return
    const cards = Array.from(grid.children).filter((child): child is HTMLElement => child instanceof HTMLElement)
    const layout = (allowAnimation = false) => {
      const style = getComputedStyle(grid)
      const columns = Number.parseInt(style.getPropertyValue(columnProperty), 10) || 2
      const gap = Number.parseFloat(style.columnGap) || 12
      const heights = Array<number>(columns).fill(0)

      // 좁은 화면으로 바뀔 때 이전의 높은 열 번호가 암묵적인 열을 만들지 않도록 먼저 보정한다.
      for (const card of cards) {
        if (Number(card.style.gridColumnStart) > columns) card.style.gridColumnStart = '1'
      }
      const cardSpans = cards.map((card) => Math.max(1, Math.ceil(card.offsetHeight + gap)))

      // 1px 단위 그리드 행을 사용해 가장 짧은 열 뒤에 실제 콘텐츠 높이만큼 배치한다.
      for (const [index, card] of cards.entries()) {
        const column = heights.indexOf(Math.min(...heights))
        const span = cardSpans[index]
        const columnStart = String(column + 1)
        const rowStart = String(heights[column] + 1)
        const rowEnd = `span ${span}`
        if (card.style.gridColumnStart !== columnStart) card.style.gridColumnStart = columnStart
        if (card.style.gridRowStart !== rowStart) card.style.gridRowStart = rowStart
        if (card.style.gridRowEnd !== rowEnd) card.style.gridRowEnd = rowEnd
        heights[column] += span
      }

      // 이전 조건을 임시 표시하는 동안에는 마지막 확정 배치를 덮어쓰지 않는다.
      if (isPending) return
      const previous = committed.current
      const isNewResult = previous?.resultKey !== resultKey
      if (isNewResult) {
        animations.current.forEach((animation) => animation.cancel())
        animations.current = []
      }
      const positions = new Map(cards.flatMap((card) => {
        const id = card.getAttribute(itemIdAttribute)
        return id ? [[id, { x: card.offsetLeft, y: card.offsetTop }] as const] : []
      }))
      committed.current = { resultKey, seasonKey, positions }
      if (!allowAnimation || !isNewResult || !animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

      const isSeasonChange = previous !== null && previous.seasonKey !== seasonKey
      // 조회가 완료된 첫 화면의 카드만 움직인다. 스크롤·추가 조회·선택 변경에는 모션을 재실행하지 않는다.
      animations.current = cards.slice(0, 12).flatMap((card, index) => {
        const id = card.getAttribute(itemIdAttribute)
        const current = id ? positions.get(id) : undefined
        const before = isSeasonChange && id ? previous.positions.get(id) : undefined
        const dx = before && current ? before.x - current.x : 0
        const dy = before && current ? before.y - current.y : 0
        if (before && Math.abs(dx) < 1 && Math.abs(dy) < 1) return []
        const canMove = Boolean(before && current && Math.abs(dy) < window.innerHeight * 2)
        return [card.animate([
          { opacity: canMove ? 1 : .35, transform: canMove ? `translate(${dx}px, ${dy}px)` : 'translateY(7px)' },
          { opacity: 1, transform: 'translate(0, 0)' },
        ], { duration: 275, delay: canMove ? 0 : Math.min(index, 5) * 20, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' })]
      })
    }

    layout(true)
    let animationFrame = 0
    const scheduleLayout = () => {
      window.cancelAnimationFrame(animationFrame)
      animationFrame = window.requestAnimationFrame(() => layout())
    }
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(scheduleLayout)
    observer?.observe(grid)
    cards.forEach((card) => observer?.observe(card))
    const onResize = () => layout()
    window.addEventListener('resize', onResize)
    return () => {
      window.cancelAnimationFrame(animationFrame)
      observer?.disconnect()
      window.removeEventListener('resize', onResize)
    }
  }, [children, resultKey, seasonKey, isPending, animate, itemIdAttribute, columnProperty])

  return (
    <div ref={gridRef} className={className}>
      {children}
    </div>
  )
}
