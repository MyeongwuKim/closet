import type { ClothingCategory } from '@closet/types'
import { ChevronLeft, ChevronRight, Ellipsis, Grid2x2, Shirt, ShoppingBag } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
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
  /** 카탈로그는 대분류를 계속 유지하고 세부 종류는 별도 팝오버에서 선택한다. */
  presentation?: 'drilldown' | 'catalog'
  onCategoryChange: (value: ClothingCategory | null) => void
  onSubcategoryChange: (value: string | null) => void
}

/** 옷 종류를 선택한다. 코디 매칭 화면의 기존 대분류/세부 종류 전환과 옷장의 고정 대분류 레일을 구분한다. */
export function ClosetCategoryFilter(props: ClosetCategoryFilterProps) {
  return props.presentation === 'catalog'
    ? <CatalogCategoryRail {...props} />
    : <DrilldownCategoryFilter {...props} />
}

const categorySilhouettes: Partial<Record<ClothingCategory, string>> = {
  bottom: 'M6 3h12l2 18h-6l-2-11-2 11H4L6 3Zm0 5h12m-6-5v4',
  outer: 'm7 3-5 5 2 13h5V11h6v10h5l2-13-5-5-5 5-5-5Zm5 5v13',
  midlayer: 'M7 3 3 5l3 6v10h12V11l3-6-4-2-5 7-5-7Zm5 7v11',
  dress: 'M8 3 5 5l4 5-5 11h16l-5-11 4-5-3-2-4 4-4-4Zm1 7h6',
  shoes: 'M3 14v-4l5 3 3-6 4 7 5 1c2 1 2 3 1 5H3c-1 0-2-1-2-2 0-2 1-3 2-4Zm8 0 2-2m1 4 2-2',
}

function CategoryIcon({ category }: { category: ClothingCategory | null }) {
  const props = { 'aria-hidden': true as const, size: 21, strokeWidth: 1.6 }
  const silhouette = category && categorySilhouettes[category]
  if (silhouette) {
    return <svg aria-hidden="true" viewBox="0 0 24 24" width={21} height={21} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round"><path d={silhouette} /></svg>
  }
  if (category === null) return <Grid2x2 {...props} />
  if (category === 'top') return <Shirt {...props} />
  if (category === 'accessory') return <ShoppingBag {...props} />
  return <Ellipsis {...props} />
}

/** 대분류 레일은 선택 후에도 같은 위치에 유지하고, 실제로 잘리는 경우에만 좌우 이동 버튼을 표시한다. */
function CatalogCategoryRail({
  className = '',
  category,
  availableCategories,
  isLoading = false,
  onCategoryChange,
}: ClosetCategoryFilterProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const contentsRef = useRef<HTMLDivElement>(null)
  const activeRef = useRef<HTMLButtonElement>(null)
  const [edges, setEdges] = useState({ left: false, right: false })

  useLayoutEffect(() => {
    const container = scrollRef.current
    const contents = contentsRef.current
    if (!container || !contents) return

    const measureEdges = () => {
      // 이동 버튼의 공간을 제외해도 전체 레일 폭에 모두 들어오면 버튼을 숨긴다.
      const fullWidth = container.parentElement?.clientWidth ?? container.clientWidth
      const overflows = contents.scrollWidth > fullWidth + 1
      const left = overflows && container.scrollLeft > 1
      const right = overflows && container.scrollLeft + container.clientWidth < container.scrollWidth - 1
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

  useEffect(() => {
    const container = scrollRef.current
    const active = activeRef.current
    if (!container || !active || isLoading) return
    const rail = container.getBoundingClientRect()
    const tab = active.getBoundingClientRect()
    // 선택한 대분류가 잘렸을 때만 가로 위치를 이동해 나머지 탭은 제자리에 둔다.
    const distance = tab.left < rail.left ? tab.left - rail.left : tab.right > rail.right ? tab.right - rail.right : 0
    if (distance) container.scrollBy({ left: distance, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [category, isLoading])

  const scroll = (direction: -1 | 1) => {
    scrollRef.current?.scrollBy({ left: direction * 180, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  const categories = [null, ...availableCategories]

  return (
    <div className={`closet-category-rail ${className}`} aria-busy={isLoading}>
      <div className="closet-category-heading">
        <span>옷 종류</span>
        {!isLoading && (edges.left || edges.right) && (
          <div className="closet-category-arrows">
            <button type="button" aria-label="이전 옷 종류" disabled={!edges.left} onClick={() => scroll(-1)}><ChevronLeft size={14} aria-hidden="true" /></button>
            <button type="button" aria-label="다음 옷 종류" disabled={!edges.right} onClick={() => scroll(1)}><ChevronRight size={14} aria-hidden="true" /></button>
          </div>
        )}
      </div>
      <div ref={scrollRef} className="scrollbar-hidden closet-category-scroll" role="group" aria-label="옷 카테고리" inert={isLoading}>
        <div className="closet-category-tabs" ref={contentsRef}>
          {isLoading ? Array.from({ length: 4 }, (_, index) =>
            <span key={index} className="closet-category-placeholder motion-safe:animate-pulse" aria-hidden="true" />,
          ) : categories.map((value) => (
            <button
              ref={value === category ? activeRef : undefined}
              key={value ?? 'all'}
              type="button"
              aria-pressed={value === category}
              onClick={() => onCategoryChange(value)}
            >
              <CategoryIcon category={value} />
              <span>{value === null ? '전체' : closetCategoryLabels[value]}</span>
            </button>
          ))}
        </div>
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
