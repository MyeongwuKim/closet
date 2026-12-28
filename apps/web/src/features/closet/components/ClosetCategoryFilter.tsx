import type { ClothingCategory } from '@closet/types'
import { ChevronLeft, ChevronRight, Grid2x2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ClosetSubcategoryPicker } from './ClosetSubcategoryPicker'
import { ClothingCategoryIcon } from '../../../components/ClothingCategoryIcon'
import { closetCategoryLabels } from '../constants'
import '../../../styles/ClosetCategoryControls.css'

interface ClosetCategoryFilterProps {
  className?: string
  category: ClothingCategory | null
  subcategory: string | null
  availableCategories: ClothingCategory[]
  availableSubcategories: string[]
  /** 옵션을 처음 조회하는 동안 같은 높이에 종류 버튼의 자리를 유지한다. */
  isLoading?: boolean
  /** 옷장에서는 아이콘 줄과 세부 종류 줄이 같은 자리를 사용한다. */
  presentation?: 'drilldown' | 'catalog'
  onCategoryChange: (value: ClothingCategory | null) => void
  onSubcategoryChange: (value: string | null) => void
}

/** 옷장의 아이콘 탐색과 코디 생성 화면의 텍스트 탐색을 구분한다. */
export function ClosetCategoryFilter(props: ClosetCategoryFilterProps) {
  return props.presentation === 'catalog'
    ? <CatalogCategoryRail {...props} />
    : <DrilldownCategoryFilter {...props} />
}

function CatalogCategoryRail({
  className = '',
  category,
  subcategory,
  availableSubcategories,
  onSubcategoryChange,
  availableCategories,
  isLoading = false,
  onCategoryChange,
}: ClosetCategoryFilterProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const contentsRef = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const detail = useRef<HTMLDivElement>(null)
  const reduceMotion = useReducedMotion()
  const transition = { duration: reduceMotion ? 0 : 0.26, ease: 'easeOut' as const }
  const [edges, setEdges] = useState({ left: false, right: false })

  useLayoutEffect(() => {
    const container = scrollRef.current
    const contents = contentsRef.current
    if (!container || !contents) return

    const measureEdges = () => {
      // 화살표는 레일 위에 겹치므로 실제 스크롤 가능 거리만 확인한다.
      const remaining = container.scrollWidth - container.clientWidth - container.scrollLeft
      const left = container.scrollLeft > 1
      const right = remaining > 1
      setEdges((previous) => previous.left === left && previous.right === right ? previous : { left, right })
    }
    measureEdges()
    container.addEventListener('scroll', measureEdges, { passive: true })
    const observer = new ResizeObserver(measureEdges)
    observer.observe(container)
    observer.observe(contents)
    return () => {
      observer.disconnect()
      container.removeEventListener('scroll', measureEdges)
    }
  }, [])

  // 직접 연 경우에만 초점을 옮겨 상세에서 복귀할 때나 URL로 진입할 때의 초점을 보존한다.
  useLayoutEffect(() => {
    if (!trigger.current) return
    if (category) {
      detail.current?.querySelector('button')?.focus({ preventScroll: true })
    } else {
      trigger.current.focus({ preventScroll: true })
      trigger.current = null
    }
  }, [category])

  const scroll = (direction: -1 | 1) => {
    scrollRef.current?.scrollBy({ left: direction * 180, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  const chooseCategory = ({ currentTarget }: MouseEvent<HTMLButtonElement>) => {
    const value = availableCategories.find(option => option === currentTarget.value) ?? null
    if (value) trigger.current = currentTarget
    onCategoryChange(value)
  }
  const loadingCategories = !category && isLoading
  const categories = [null, ...availableCategories]

  return (
    <div className={`closet-category-rail ${className}`}>
      <div inert={Boolean(category)} aria-hidden={Boolean(category)}>
        <motion.div className="relative min-w-0" initial={false}
          animate={{ x: category ? '-100%' : '0%' }} transition={transition}>
          {!loadingCategories && (
            <div className="closet-category-arrows">
              <button type="button" aria-label="이전 옷 종류" disabled={!edges.left} onClick={() => scroll(-1)}><ChevronLeft size={19} aria-hidden="true" /></button>
              <button type="button" aria-label="다음 옷 종류" disabled={!edges.right} onClick={() => scroll(1)}><ChevronRight size={19} aria-hidden="true" /></button>
            </div>
          )}
          <div ref={scrollRef} className="scrollbar-hidden closet-category-scroll" role="group" aria-label="옷 카테고리" inert={loadingCategories}>
            <div className="closet-category-tabs" ref={contentsRef}>
              {loadingCategories ? Array.from({ length: 4 }, (_, index) =>
                <span key={index} className="closet-category-placeholder motion-safe:animate-pulse" aria-hidden="true" />,
              ) : categories.map((value) => (
                <button
                  key={value ?? 'all'}
                  type="button"
                  aria-pressed={value === category}
                  value={value ?? ''}
                  onClick={chooseCategory}
                >
                  {value ? <ClothingCategoryIcon category={value} size={21} strokeWidth={1.6} /> : <Grid2x2 aria-hidden="true" size={21} strokeWidth={1.6} />}
                  <span>{value === null ? '전체' : closetCategoryLabels[value]}</span>
                  {value === category && <motion.span aria-hidden="true" className="closet-category-indicator"
                    layoutId="closet-category-indicator" transition={{ duration: reduceMotion ? 0 : 0.2, ease: 'easeOut' }} />}
                </button>
              ))}
            </div>
          </div>
        </motion.div>
      </div>
      <div ref={detail} className="absolute inset-0" inert={!category} aria-hidden={!category}>
        <AnimatePresence initial={false}>
          {category && (
            <motion.div key={category} className="absolute inset-0 grid items-center"
              initial={{ x: '100%' }} animate={{ x: '0%' }} exit={{ x: '100%' }} transition={transition}>
              <ClosetSubcategoryPicker category={category} value={subcategory} options={availableSubcategories}
                isLoading={isLoading} onBack={() => onCategoryChange(null)} onChange={onSubcategoryChange} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

function DrilldownCategoryFilter({
  className = 'mt-6',
  category,
  subcategory,
  availableCategories,
  availableSubcategories,
  isLoading = false,
  onCategoryChange,
  onSubcategoryChange,
}: ClosetCategoryFilterProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const activeButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const animationFrame = window.requestAnimationFrame(() => {
      const container = scrollContainerRef.current
      const activeButton = activeButtonRef.current
      if (!container || !activeButton) return

      const containerRect = container.getBoundingClientRect()
      const buttonRect = activeButton.getBoundingClientRect()
      const nextScrollLeft =
        container.scrollLeft +
        buttonRect.left -
        containerRect.left -
        (containerRect.width - buttonRect.width) / 2

      container.scrollTo({
        left: nextScrollLeft,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'auto'
          : 'smooth',
      })
    })

    return () => window.cancelAnimationFrame(animationFrame)
  }, [category, subcategory, isLoading])

  const selectCategory = (nextCategory: ClothingCategory | null) => {
    onCategoryChange(nextCategory)
  }

  return (
    <div
      ref={scrollContainerRef}
      className={`scrollbar-hidden flex gap-2 overflow-x-auto pb-1 ${className}`}
      aria-label={category ? `${closetCategoryLabels[category]} 세부 종류` : '옷 카테고리'}
      aria-busy={isLoading}
      inert={isLoading}
    >
      {isLoading ? (
        Array.from({ length: 4 }, (_, index) => <span className="h-11 w-16 shrink-0 motion-safe:animate-pulse rounded-full bg-line/40" aria-hidden="true" key={index} />)
      ) : category === null ? (
        <>
          <button
            ref={activeButtonRef}
            type="button"
            onClick={() => selectCategory(null)}
            aria-pressed={true}
            className="flex h-11 shrink-0 items-center rounded-full bg-ink px-4 text-sm font-medium text-white"
          >
            전체
          </button>
          {availableCategories.map((availableCategory) => (
            <button
              type="button"
              onClick={() => selectCategory(availableCategory)}
              aria-pressed={false}
              className="flex h-11 shrink-0 items-center rounded-full border border-line bg-surface px-4 text-sm font-medium text-muted hover:text-ink"
              key={availableCategory}
            >
              {closetCategoryLabels[availableCategory]}
            </button>
          ))}
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={() => selectCategory(null)}
            className="flex size-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-muted hover:border-ink hover:text-ink"
            aria-label="큰 카테고리로 돌아가기"
          >
            <ChevronLeft size={17} />
          </button>
          <button
            ref={subcategory === null ? activeButtonRef : undefined}
            type="button"
            onClick={() => onSubcategoryChange(null)}
            aria-pressed={subcategory === null}
            className={`flex h-11 shrink-0 items-center rounded-full px-4 text-sm font-medium ${
              subcategory === null
                ? 'bg-accent text-surface'
                : 'border border-line bg-surface text-muted hover:text-ink'
            }`}
          >
            {closetCategoryLabels[category]} 전체
          </button>
          {availableSubcategories.map((availableSubcategory) => (
            <button
              ref={
                subcategory === availableSubcategory
                  ? activeButtonRef
                  : undefined
              }
              type="button"
              onClick={() => onSubcategoryChange(availableSubcategory)}
              aria-pressed={subcategory === availableSubcategory}
              className={`flex h-11 shrink-0 items-center rounded-full px-4 text-sm font-medium ${
                subcategory === availableSubcategory
                  ? 'bg-accent text-surface'
                  : 'border border-line bg-surface text-muted hover:text-ink'
              }`}
              key={availableSubcategory}
            >
              {availableSubcategory}
            </button>
          ))}
        </>
      )}
    </div>
  )
}
