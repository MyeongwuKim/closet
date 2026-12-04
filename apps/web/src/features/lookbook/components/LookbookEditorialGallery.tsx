import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { CalendarPlus, ChevronLeft, ChevronRight, LayoutGrid, LoaderCircle, Sparkles } from 'lucide-react'
import type { WardrobeItem } from '@closet/types'
import { formatSeasonLabels } from '../../../constants/seasons'
import { getOutfitStyleLabel } from '../../../constants/styleOptions'
import { trapDialogFocus } from '../../../lib/dialogFocus'
import type { OutfitWearSummary } from '../hooks/useOutfitWearSummaries'
import { useLookbookEditorialMotion } from '../hooks/useLookbookEditorialMotion'
import type { LookbookViewMode, SavedOutfit } from '../types'
import { getSavedOutfitItems } from '../utils/savedOutfitItems'
import { OutfitCardVisual } from './OutfitCardVisual'
import { OutfitWearStatus } from './OutfitWearStatus'
import './LookbookEditorialGallery.css'

interface LookbookEditorialGalleryProps {
  outfits: SavedOutfit[]
  items: WardrobeItem[]
  viewMode: LookbookViewMode
  wearSummaries: Map<string, OutfitWearSummary>
  activeId: string
  onActiveChange: (id: string) => void
  onClose: () => void
  onDetail: (outfit: SavedOutfit) => void
  onAssign: (outfit: SavedOutfit) => void
  /** 상세·플래너 배정 창이 열려 있으면 뒤쪽 화보의 조작과 키보드 탐색을 막는다. */
  isCovered?: boolean
  totalCount: number
  hasNextPage: boolean
  isFetchingNextPage: boolean
  isFetchNextPageError: boolean
  onLoadMore: () => void
  filterLabel?: string
}

interface EditorialSlideProps {
  outfit: SavedOutfit
  items: WardrobeItem[]
  viewMode: LookbookViewMode
  wearSummary?: OutfitWearSummary
  index: number
  total: number
  offset: -1 | 0 | 1
}

const formatPage = (value: number) => String(value).padStart(2, '0')

/** 현재 데이터로 화보 한 장을 구성한다. 인접 화보는 화면 밖에서 대기하고, 접근성에는 중앙 화보만 노출한다. */
function EditorialSlide({ outfit, items, viewMode, wearSummary, index, total, offset }: EditorialSlideProps) {
  const outfitItems = getSavedOutfitItems(outfit, items)
  const colors = [...new Set(outfitItems.map((item) => item.colorDetailName || item.colorName).filter(Boolean))]
  const hasPreview = viewMode === 'ai' && Boolean(outfit.previewImageUrl)
  const style = {
    '--editorial-position': `${offset * 100}%`,
    '--editorial-art-offset': `${offset * -14}%`,
    '--editorial-caption-offset': `${offset * -10}%`,
  } as CSSProperties
  return (
    <article
      className="lookbook-editorial-slide"
      aria-hidden={offset !== 0 || undefined}
      data-offset={offset}
      data-outfit-id={outfit.id}
      style={style}
    >
      <div className="lookbook-editorial-art" data-ai-preview={hasPreview || undefined}>
        <div className="lookbook-editorial-art-heading">
          <span className="lookbook-editorial-number">LOOK <strong>{formatPage(index + 1)}</strong></span>
          <span className="lookbook-editorial-season">{outfit.seasons.length > 0 ? formatSeasonLabels(outfit.seasons) : '계절 미지정'}</span>
        </div>
        <div className="lookbook-editorial-art-content">
          <OutfitCardVisual
            outfit={outfit}
            items={items}
            viewMode={viewMode}
            className="lookbook-editorial-visual size-full"
          />
        </div>
        <div className="lookbook-editorial-art-footer">
          {hasPreview ? <span className="flex min-w-0 items-center gap-1"><Sparkles size={12} aria-hidden="true" /> AI 룩북</span>
            : <span className="truncate" title={colors.join(' · ')}>{colors.join(' · ')}</span>}
          <span className="shrink-0">{outfit.layers.length}벌</span>
        </div>
      </div>
      <div className="lookbook-editorial-caption">
        <div className="lookbook-editorial-caption-top">
          <span className="truncate">{getOutfitStyleLabel(outfit.style)}</span>
          <span className="shrink-0">STYLE ARCHIVE&nbsp; {formatPage(index + 1)} / {formatPage(total)}</span>
        </div>
        <h2 className="lookbook-editorial-title" title={outfit.name}>{outfit.name}</h2>
        <div className="lookbook-editorial-wear">
          <OutfitWearStatus summary={wearSummary} compact />
        </div>
      </div>
    </article>
  )
}

/** 필터 결과에 담긴 실제 코디를 가로 화보로 탐색한다. 선택 ID·조회·상세·플래너 변경은 부모가 관리한다. */
export function LookbookEditorialGallery({
  outfits, items, viewMode, wearSummaries, activeId, onActiveChange, onClose, onDetail, onAssign,
  isCovered = false, totalCount, hasNextPage, isFetchingNextPage, isFetchNextPageError, onLoadMore, filterLabel,
}: LookbookEditorialGalleryProps) {
  const dialogRef = useRef<HTMLElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const lastFocus = useRef<HTMLElement | null>(null)
  const prefetchedCount = useRef<number | null>(null)
  const pendingNextId = useRef<string | null>(null)
  const activeIndex = Math.max(0, outfits.findIndex((outfit) => outfit.id === activeId))
  const active = outfits[activeIndex]
  const previous = outfits[activeIndex - 1]
  const next = outfits[activeIndex + 1]
  const total = Math.max(totalCount, outfits.length)
  const activeItems = active ? getSavedOutfitItems(active, items) : []
  const canAssign = Boolean(active && activeItems.length > 0
    && activeItems.length === active.layers.length && !activeItems.some((item) => item.archivedAt))

  // 마지막으로 조회된 화보에서 사용자가 다음을 요청한 경우에만 추가 응답 뒤 이어서 한 장 이동한다.
  const requestNext = () => {
    if (!active || !hasNextPage || isCovered) return
    pendingNextId.current = active.id
    if (!isFetchingNextPage) {
      prefetchedCount.current = outfits.length
      onLoadMore()
    }
  }

  const {
    stageRef, move, isMoving, idleVersion, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onLostPointerCapture,
  } = useLookbookEditorialMotion({
    activeId: active?.id ?? '',
    previousId: previous?.id,
    nextId: next?.id,
    isCovered,
    onActiveChange,
    onNextBoundary: requestNext,
  })

  useLayoutEffect(() => {
    const focusedBefore = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
      if (focusedBefore?.isConnected) focusedBefore.focus({ preventScroll: true })
    }
  }, [])

  // 상세·배정 창에서 돌아오거나 마지막 탐색 버튼이 비활성화되면 초점을 복원한다.
  useLayoutEffect(() => {
    if (isCovered) return
    const restore = () => {
      const focused = document.activeElement
      if (dialogRef.current?.contains(focused) && !(focused instanceof HTMLButtonElement && focused.disabled)) return
      const last = lastFocus.current
      const target = last?.isConnected && !(last instanceof HTMLButtonElement && last.disabled) ? last : closeButtonRef.current
      target?.focus({ preventScroll: true })
    }
    restore()
    // 다른 모달의 정리 효과가 뒤늦게 초점을 이동하는 경우도 현재 화보로 되돌린다.
    const frame = requestAnimationFrame(restore)
    return () => cancelAnimationFrame(frame)
  }, [isCovered, activeIndex, isFetchingNextPage, hasNextPage])

  useEffect(() => {
    if (isCovered || !active || prefetchedCount.current === outfits.length
      || !hasNextPage || isFetchingNextPage || isFetchNextPageError || activeIndex < outfits.length - 2) return
    // 같은 길이의 페이지에서는 한 번만 자동 요청한다. 실패·추가 결과가 없으면 이용자가 다시 시도할 수 있다.
    prefetchedCount.current = outfits.length
    onLoadMore()
  }, [active, activeIndex, outfits.length, isCovered, hasNextPage, isFetchingNextPage, isFetchNextPageError, onLoadMore])

  useEffect(() => {
    if (!pendingNextId.current) return
    if (pendingNextId.current !== active?.id || (isFetchNextPageError && !isFetchingNextPage)) {
      pendingNextId.current = null
      return
    }
    if (!isCovered && next && !isMoving()) {
      pendingNextId.current = null
      move(1)
    } else if (!hasNextPage && !next) pendingNextId.current = null
  }, [active?.id, next, hasNextPage, isCovered, isFetchNextPageError, isFetchingNextPage, move, isMoving, idleVersion])

  const canMoveNext = Boolean(next || hasNextPage)
  const isLoadingNext = !next && isFetchingNextPage
  const nextLabel = next ? '다음 코디' : isFetchNextPageError && hasNextPage ? '다음 코디 다시 시도' : '다음 코디 불러오기'
  const navigate = (direction: -1 | 1) => {
    if (isCovered || (direction === 1 && isLoadingNext)) return
    move(direction)
  }
  const jumpTo = (index: number) => {
    const outfit = outfits[index]
    if (!outfit || index === activeIndex || isCovered || isMoving()) return
    if (Math.abs(index - activeIndex) === 1) navigate(index > activeIndex ? 1 : -1)
    else onActiveChange(outfit.id)
  }
  const actOnActive = (action: (outfit: SavedOutfit) => void) => {
    if (active && !isCovered && !isMoving()) action(active)
  }

  return createPortal(
    <section
      ref={dialogRef}
      className="lookbook-editorial-gallery"
      role="dialog"
      aria-modal={!isCovered || undefined}
      aria-label="코디북 화보"
      inert={isCovered}
      onFocusCapture={(event) => { if (event.target instanceof HTMLElement) lastFocus.current = event.target }}
      onKeyDown={(event) => {
        if (isCovered) return
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          onClose()
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault()
          navigate(event.key === 'ArrowLeft' ? -1 : 1)
        } else trapDialogFocus(event, dialogRef.current)
      }}
    >
      <header className="lookbook-editorial-header">
        <div className="lookbook-editorial-header-inner">
          <span className="lookbook-editorial-brand">wearroom<span>.</span></span>
          <button type="button" ref={closeButtonRef} className="lookbook-editorial-list-button" onClick={onClose}>
            <LayoutGrid size={16} aria-hidden="true" /> 목록 보기
          </button>
        </div>
      </header>
      <div className="lookbook-editorial-body">
        <div className="lookbook-editorial-edition">
          <span className="font-semibold shrink-0">코디북 · 화보</span>
          <span className="truncate" title={filterLabel}>{filterLabel || '저장 코디'}</span>
        </div>
        {!active ? <p className="lookbook-editorial-empty">조건에 맞는 코디가 없어요.</p> : <>
          <div
            ref={stageRef}
            className="lookbook-editorial-stage"
            aria-label="좌우로 스와이프하여 코디 탐색"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            onLostPointerCapture={onLostPointerCapture}
            onDragStart={(event) => event.preventDefault()}
          >
            {previous && <EditorialSlide key={previous.id} outfit={previous} items={items} viewMode={viewMode} wearSummary={wearSummaries.get(previous.id)} index={activeIndex - 1} total={total} offset={-1} />}
            <EditorialSlide key={active.id} outfit={active} items={items} viewMode={viewMode} wearSummary={wearSummaries.get(active.id)} index={activeIndex} total={total} offset={0} />
            {next && <EditorialSlide key={next.id} outfit={next} items={items} viewMode={viewMode} wearSummary={wearSummaries.get(next.id)} index={activeIndex + 1} total={total} offset={1} />}
          </div>
          <nav className="lookbook-editorial-nav" aria-label="화보 탐색">
            <button type="button" className="lookbook-editorial-arrow" aria-label="이전 코디" disabled={!previous} onClick={() => navigate(-1)}>
              <ChevronLeft size={21} aria-hidden="true" />
            </button>
            <div className="lookbook-editorial-progress-container">
              <span className="sr-only" role="progressbar" aria-label="화보 진행" aria-valuemin={0} aria-valuemax={total} aria-valuenow={activeIndex + 1} />
              <div className="lookbook-editorial-progress" role={total <= 12 ? 'group' : undefined} aria-label={total <= 12 ? '화보 페이지 선택' : undefined}>
                {total <= 12 ? Array.from({ length: total }, (_, index) => outfits[index]
                  ? <button type="button" key={index} aria-label={`LOOK ${formatPage(index + 1)}`} aria-current={index === activeIndex || undefined} onClick={() => jumpTo(index)} />
                  : <span key={index} aria-hidden="true" />)
                  : <span className="lookbook-editorial-progress-track" aria-hidden="true">
                    <span style={{ '--editorial-index': (activeIndex + 1) / total } as CSSProperties} />
                  </span>}
              </div>
              {isLoadingNext ? <span role="status" className="lookbook-editorial-nav-note">다음 코디를 불러오는 중…</span>
                : !next && hasNextPage && isFetchNextPageError ? <span role="alert" className="lookbook-editorial-nav-note">다음 코디를 다시 불러올 수 있어요.</span>
                  : <span className="sr-only" role="status">{active.name} · {activeIndex + 1} / {total}</span>}
            </div>
            <button type="button" className="lookbook-editorial-arrow" aria-label={nextLabel} disabled={!canMoveNext || isLoadingNext} onClick={() => navigate(1)}>
              {isLoadingNext ? <LoaderCircle size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <ChevronRight size={21} aria-hidden="true" />}
            </button>
          </nav>
        </>}
      </div>
      {active && <footer className="lookbook-editorial-footer">
        <div className="lookbook-editorial-actions">
          <button type="button" className="lookbook-editorial-detail" onClick={() => actOnActive(onDetail)}>상세 보기</button>
          <button type="button" className="lookbook-editorial-assign" disabled={!canAssign} onClick={() => actOnActive(onAssign)}>
            <CalendarPlus size={17} aria-hidden="true" /> 플래너에 담기
          </button>
          {!canAssign && <p className="col-span-2 text-[11px] text-muted text-center">삭제되었거나 확인할 수 없는 옷이 있어요. 상세에서 코디 구성을 수정해주세요.</p>}
        </div>
      </footer>}
    </section>,
    document.body,
  )
}
