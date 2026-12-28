import { useEffect, useId, useLayoutEffect, useRef, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, CloudSun, Flower2, Leaf, Plus, Snowflake, Sun, X } from 'lucide-react'
import type { WardrobeItem } from '@closet/types'
import { CatalogImage } from '../../../components/CatalogImage'
import { formatSeasonLabels } from '../../../constants/seasons'
import { trapDialogFocus } from '../../../lib/dialogFocus'
import { closetCategoryLabels } from '../constants'
import { ClosetItemVisual } from './ClosetItemVisual'
import './ClosetItemFocus.css'

const seasonIcons = { spring: Flower2, summer: Sun, autumn: Leaf, winter: Snowflake }

interface ClosetItemFocusProps {
  /** 현재 필터·정렬에 맞게 조회된 옷의 목록 순서다. */
  items: WardrobeItem[]
  activeItemId: string
  selectedIds: string[]
  /** 처음 연 사진의 화면 내 위치. 없으면 중앙에서 짧게 등장한다. */
  originRect: DOMRect | null
  onChangeItem: (id: string) => void
  onToggleSelection: (item: WardrobeItem) => void
  onOpenDetail: (id: string) => void
  onClose: () => void
}

/** 옷장의 스크롤 위치를 유지한 채 현재 옷의 사진과 기본 정보를 확대하고, 조회 순서대로 옷을 넘기거나 코디 선택·기존 상세 화면 진입을 요청한다. */
export function ClosetItemFocus({
  items,
  activeItemId,
  selectedIds,
  originRect,
  onChangeItem,
  onToggleSelection,
  onOpenDetail,
  onClose,
}: ClosetItemFocusProps) {
  const titleId = useId()
  const panelRef = useRef<HTMLElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const openingRect = useRef(originRect)
  const index = items.findIndex((item) => item.id === activeItemId)
  const item = items[index]

  const previousPhoto = items[index - 1]?.imageUrl
  const nextPhoto = items[index + 1]?.imageUrl

  // 목록은 썸네일만 받으므로 빠른 보기에서 양옆 옷의 큰 사진을 낮은 우선순위로 미리 요청한다.
  useEffect(() => {
    if (index < 0) return
    for (const src of [previousPhoto, nextPhoto]) {
      if (!src) continue
      const image = new Image()
      image.fetchPriority = 'low'
      image.src = src
    }
  }, [index, previousPhoto, nextPhoto])

  useLayoutEffect(() => {
    const panel = panelRef.current
    if (!panel) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeButtonRef.current?.focus({ preventScroll: true })

    // 처음 선택한 사진의 중심에서 대화상자까지 확대한다. 다음 옷을 고를 때는 다시 확대하지 않는다.
    let animation: Animation | undefined
    if (typeof panel.animate === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const origin = openingRect.current
      const target = panel.getBoundingClientRect()
      const from = origin && origin.width > 0 && origin.height > 0
        ? `translate(${origin.left + origin.width / 2 - (target.left + target.width / 2)}px, ${origin.top + origin.height / 2 - (target.top + target.height / 2)}px) scale(${Math.min(origin.width / target.width, origin.height / target.height, 1)})`
        : 'scale(.96)'
      animation = panel.animate(
        [{ transform: from, opacity: .35 }, { transform: 'none', opacity: 1 }],
        { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' },
      )
    }

    return () => {
      animation?.cancel()
      document.body.style.overflow = previousOverflow
    }
  }, [])

  if (!item) return null

  const SeasonIcon = item.seasons.length === 1 ? seasonIcons[item.seasons[0]] : CloudSun
  const selected = selectedIds.includes(item.id)
  const category = item.category ? closetCategoryLabels[item.category] : '미분류'

  const changeItem = (offset: -1 | 1) => {
    const next = items[index + offset]
    if (next) onChangeItem(next.id)
  }

  return createPortal(
    <div
      className="closet-focus-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        ref={panelRef}
        className="closet-focus-panel"
        role="dialog"
        aria-modal="true"
        aria-label="옷 빠른 보기"
        aria-describedby={titleId}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            onClose()
          } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault()
            changeItem(event.key === 'ArrowLeft' ? -1 : 1)
          }
          trapDialogFocus(event, panelRef.current)
        }}
      >
        <div className="closet-focus-body">
          <div className="closet-focus-photo" style={{ '--garment-color': item.colorHex } as CSSProperties}>
            {item.imageUrl
              ? <CatalogImage fullSize src={item.imageUrl} alt={item.name} className="h-full w-full object-contain" />
              : <ClosetItemVisual item={item} />}
            <p className="closet-focus-category">
              {category}{item.subcategory && item.subcategory !== category && ` / ${item.subcategory}`}
            </p>
            <button type="button" ref={closeButtonRef} className="closet-focus-close" aria-label="빠른 보기 닫기" onClick={onClose}>
              <X size={19} aria-hidden="true" />
            </button>
            <div className="closet-focus-nav" aria-label="옷 탐색">
              <button type="button" aria-disabled={index === 0} onClick={() => changeItem(-1)} aria-label="이전 옷">
                <ChevronLeft size={20} strokeWidth={1.6} aria-hidden="true" />
              </button>
              <span className="closet-focus-count" aria-hidden="true">{index + 1} / {items.length}</span>
              <button type="button" aria-disabled={index === items.length - 1} onClick={() => changeItem(1)} aria-label="다음 옷">
                <ChevronRight size={20} strokeWidth={1.6} aria-hidden="true" />
              </button>
              <span className="sr-only" aria-live="polite">{item.name}, {items.length}개 중 {index + 1}번째 옷</span>
            </div>
          </div>
          <div className="closet-focus-copy">
            <p className="closet-focus-brand">{item.brandName}</p>
            <h2 id={titleId} className="closet-focus-title">{item.name}</h2>
            <dl className="closet-focus-spec">
              <div>
                <dt className="sr-only">색상</dt>
                <dd>
                  <span className="closet-focus-swatch" aria-hidden="true" style={{ backgroundColor: item.colorHex }} />
                  <span className="truncate">{item.colorDetailName || item.colorName || '미등록'}</span>
                </dd>
              </div>
              <div>
                <dt className="sr-only">계절</dt>
                <dd><SeasonIcon size={15} aria-hidden="true" />{formatSeasonLabels(item.seasons) || '미등록'}</dd>
              </div>
            </dl>
            <div className="closet-focus-actions">
              <button
                type="button"
                aria-pressed={selected}
                className="closet-focus-select"
                onClick={() => onToggleSelection(item)}
              >
                {selected ? <Check size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
                {selected ? '선택 해제' : '코디로 선택'}
              </button>
              <button type="button" onClick={() => onOpenDetail(item.id)} className="closet-focus-detail" aria-label="상세 보기" title="상세 보기">
                <ArrowUpRight size={21} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>,
    document.body,
  )
}
