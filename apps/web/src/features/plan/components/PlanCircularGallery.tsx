import { useRef } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { PlanEntry } from '../data/weeklyPlan'

export interface PlanDateSlide {
  entry: PlanEntry
  position: 'previous' | 'center' | 'next'
  status: 'ready' | 'loading' | 'error'
  visual: ReactNode
  detailPath?: string
  detailLabel?: string
  actions?: ReactNode
}

interface PlanCircularGalleryProps {
  slides: PlanDateSlide[]
  today: string
  dateNavigation: ReactNode
  onSelect: (date: string) => void
}

/** 날짜를 키로 유지해 옆 카드가 선택 날짜로 자연스럽게 이동한다. 옷 사진을 넘기는 제스처가 아니라 날짜 이동이다. */
export function PlanCircularGallery({ slides, today, dateNavigation, onSelect }: PlanCircularGalleryProps) {
  const start = useRef<{ x: number; y: number; pointerId: number } | null>(null)
  const suppressClick = useRef(false)
  // 포털 및 카드에서 열린 모달의 포인터·키보드 조작은 날짜 이동으로 전달하지 않는다.
  const isGalleryInteraction = (container: HTMLElement, target: EventTarget | null) =>
    target instanceof Element && container.contains(target) && !target.closest('dialog, [role="dialog"], [role="alertdialog"]')

  const resetDrag = (element: HTMLElement) => {
    element.style.removeProperty('--gallery-drag')
    delete element.dataset.dragging
  }
  const move = (offset: -1 | 1) => {
    const next = slides.find((slide) => slide.position === (offset < 0 ? 'previous' : 'next'))
    if (next) onSelect(next.entry.date)
  }

  return (
    <section className="plan-circular-gallery" aria-label="날짜별 착장 갤러리" aria-roledescription="캐러셀" data-plan-gallery="" tabIndex={0}
      onKeyDown={(event) => {
        if (!isGalleryInteraction(event.currentTarget, event.target) || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
        event.preventDefault()
        move(event.key === 'ArrowLeft' ? -1 : 1)
        event.currentTarget.focus({ preventScroll: true })
      }}
    >
      <div className="plan-gallery-track"
        onPointerDown={(event) => {
          suppressClick.current = false
          if (!isGalleryInteraction(event.currentTarget, event.target) || !event.isPrimary || event.button !== 0) return
          start.current = { x: event.clientX, y: event.clientY, pointerId: event.pointerId }
        }}
        onPointerMove={(event) => {
          const origin = start.current
          if (origin?.pointerId !== event.pointerId) return
          const x = event.clientX - origin.x
          const y = event.clientY - origin.y
          if (Math.abs(y) > 12 && Math.abs(y) > Math.abs(x)) {
            start.current = null
            resetDrag(event.currentTarget)
            return
          }
          if (Math.abs(x) > 10 && Math.abs(x) > Math.abs(y)) {
            event.currentTarget.dataset.dragging = 'true'
            event.currentTarget.setPointerCapture(event.pointerId)
            event.currentTarget.style.setProperty('--gallery-drag', `${Math.max(-170, Math.min(170, x * .8))}px`)
          }
        }}
        onPointerUp={(event) => {
          const origin = start.current
          start.current = null
          resetDrag(event.currentTarget)
          if (origin?.pointerId !== event.pointerId) return
          const x = event.clientX - origin.x
          const y = event.clientY - origin.y
          if (Math.abs(x) > 42 && Math.abs(x) > Math.abs(y) * 1.4) {
            suppressClick.current = true
            move(x < 0 ? 1 : -1)
          }
        }}
        onPointerCancel={(event) => { start.current = null; resetDrag(event.currentTarget) }}
        onPointerLeave={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) return
          start.current = null
          resetDrag(event.currentTarget)
        }}
        onClickCapture={(event) => {
          if (isGalleryInteraction(event.currentTarget, event.target) && suppressClick.current && event.detail !== 0) {
            suppressClick.current = false
            event.stopPropagation()
            event.preventDefault()
          }
        }}
        onDragStart={(event) => event.preventDefault()}
      >
        {slides.map(({ entry, position, status, visual, detailPath, detailLabel, actions }) => {
          const isCenter = position === 'center'
          const date = new Date(`${entry.date}T00:00:00`)
          const dateLabel = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' }).format(date)
          const shortDate = entry.date.slice(5).replace('-', '.')
          const hasOutfit = Boolean(entry.outfitId || entry.itemIds.length || entry.previewImageUrl)
          const dateHeading = (
            <div className="plan-gallery-date">
              <span className="plan-gallery-date-full" title={dateLabel}>{dateLabel}</span>
              <span className="plan-gallery-date-short" aria-hidden="true">{shortDate}</span>
              {isCenter ? dateNavigation : entry.date === today && <span className="plan-gallery-today-tag">오늘</span>}
            </div>
          )
          const contents = <>
            <div className="plan-gallery-visual">{visual}</div>
            {(!isCenter || hasOutfit || status !== 'ready') && <span className="plan-gallery-card-caption">
              {status === 'loading' ? <span className="plan-gallery-placeholder-line" /> : <span className="plan-gallery-name">{status === 'error' ? '불러오기 실패' : entry.title || '코디 미정'}</span>}
            </span>}
          </>
          return (
            <article key={entry.date} className="plan-gallery-card" data-position={position} data-date={entry.date} data-empty={status === 'ready' && !hasOutfit || undefined}
              aria-current={isCenter ? 'date' : undefined} aria-hidden={!isCenter || undefined}>
              <div className="plan-gallery-card-content">
                {dateHeading}
                {detailPath ? <Link className="plan-gallery-card-body plan-gallery-detail-link" to={detailPath} aria-label={detailLabel}>{contents}</Link>
                  : <div className="plan-gallery-card-body">{contents}</div>}
                {isCenter && <div className="plan-gallery-card-actions">
                  {detailPath && <Link className="plan-gallery-view" to={detailPath}>코디 보기</Link>}
                  {actions}
                </div>}
              </div>
            </article>
          )
        })}
        {/* 옆 카드 전체를 누를 수 있는 탐색 영역으로 사용한다. 유리 화살표만 작게 표시한다. */}
        {(['previous', 'next'] as const).map((position) => {
          const slide = slides.find((candidate) => candidate.position === position)
          if (!slide) return null
          const Icon = position === 'previous' ? ChevronLeft : ChevronRight
          return <button type="button" key={position} className="plan-gallery-edge" data-direction={position}
            aria-label={position === 'previous' ? '이전 날짜' : '다음 날짜'} aria-description={`${slide.entry.date} 일간 플래너 보기`}
            onClick={() => onSelect(slide.entry.date)}>
            <span className="plan-gallery-glass-arrow"><Icon size={18} strokeWidth={1.7} aria-hidden="true" /></span>
          </button>
        })}
      </div>
    </section>
  )
}
