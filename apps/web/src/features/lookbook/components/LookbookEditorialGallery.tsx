import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react'
import { CalendarPlus, ChevronLeft, ChevronRight, LoaderCircle, Sparkles } from 'lucide-react'
import type { WardrobeItem } from '@closet/types'
import { formatSeasonLabels } from '../../../constants/seasons'
import { getOutfitStyleLabel } from '../../../constants/styleOptions'
import type { OutfitWearSummary } from '../hooks/useOutfitWearSummaries'
import { useLookbookEditorialMotion } from '../hooks/useLookbookEditorialMotion'
import type { LookbookViewMode, SavedOutfit } from '../types'
import { getSavedOutfitItems } from '../utils/savedOutfitItems'
import { LookbookPhotoAccessories } from './LookbookPhotoAccessories'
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
  /** 새 필터 결과 대기 중에는 이전 코디를 조작하거나 추가 조회하지 않는다. */
  isPending?: boolean
}

interface EditorialSlideProps {
  outfit: SavedOutfit
  items: WardrobeItem[]
  viewMode: LookbookViewMode
  wearSummary?: OutfitWearSummary
  index: number
  offset: -1 | 0 | 1
}

const formatPage = (value: number) => String(value).padStart(2, '0')

/** 실제 저장 코디를 한 장의 잡지 지면으로 구성한다. 접근성에는 현재 지면만 노출한다. */
function EditorialSlide({ outfit, items, viewMode, wearSummary, index, offset }: EditorialSlideProps) {
  const outfitItems = getSavedOutfitItems(outfit, items)
  const colors = [...new Set(outfitItems.map((item) => item.colorDetailName || item.colorName).filter(Boolean))]
  const swatches = [...new Set(outfitItems.map((item) => item.colorHex).filter((hex) => /^#[0-9a-f]{6}$/i.test(hex)))].slice(0, 6)
  const hasPreview = viewMode === 'ai' && Boolean(outfit.previewImageUrl)
  return (
    <article className="lookbook-editorial-slide" aria-hidden={offset !== 0 || undefined}
      data-offset={offset} data-outfit-id={outfit.id}>
      <div className="lookbook-editorial-masthead">
        <span>WEARROOM / LOOKS</span>
        <span className="lookbook-editorial-season">{outfit.seasons.length > 0 ? formatSeasonLabels(outfit.seasons) : '계절 미지정'} · {outfit.layers.length}벌</span>
      </div>
      <div className="lookbook-editorial-heading">
        <span className="lookbook-editorial-number" aria-hidden="true">{formatPage(index + 1)}</span>
        <div className="min-w-0">
          <h2 className="lookbook-editorial-title" title={outfit.name}>{outfit.name}</h2>
          <p className="lookbook-editorial-style">{getOutfitStyleLabel(outfit.style)} 스타일</p>
        </div>
      </div>
      <div className="lookbook-editorial-art" data-ai-preview={hasPreview || undefined}>
        <OutfitCardVisual outfit={outfit} items={items} viewMode={viewMode} className="lookbook-editorial-visual size-full" />
        {hasPreview && <LookbookPhotoAccessories items={outfitItems} compact />}
        {hasPreview && <span className="lookbook-editorial-ai"><Sparkles size={12} aria-hidden="true" /> AI 룩북</span>}
      </div>
      <div className="lookbook-editorial-art-footer">
        {swatches.length > 0 && <div className="lookbook-editorial-swatches" aria-hidden="true">
          {swatches.map((hex) => <span key={hex} style={{ backgroundColor: hex }} />)}
        </div>}
        {colors.length > 0 && <span className="truncate" title={colors.join(' · ')}>{colors.join(' · ')}</span>}
      </div>
      <div className="lookbook-editorial-wear"><OutfitWearStatus summary={wearSummary} compact /></div>
    </article>
  )
}

/** 필터 결과에 담긴 실제 코디를 가로 화보로 탐색한다. 선택 ID·조회·상세·플래너 변경은 부모가 관리한다. */
export function LookbookEditorialGallery({
  outfits, items, viewMode, wearSummaries, activeId, onActiveChange, onClose, onDetail, onAssign,
  isCovered = false, totalCount, hasNextPage, isFetchingNextPage, isFetchNextPageError, onLoadMore, isPending = false,
}: LookbookEditorialGalleryProps) {
  const galleryRef = useRef<HTMLElement>(null)
  const wasCovered = useRef(false)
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
    if (!active || !hasNextPage || isCovered || isPending) return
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
    isCovered: isCovered || isPending,
    onActiveChange,
    onNextBoundary: requestNext,
  })

  // 전환 버튼과 필터의 초점을 빼앗지 않는다. 상세·배정 창에서 돌아온 경우에만 기존 화보 조작으로 복귀한다.
  useLayoutEffect(() => {
    if (isCovered) {
      wasCovered.current = true
      return
    }
    if (!wasCovered.current) return
    wasCovered.current = false
    const restore = () => {
      const last = lastFocus.current
      if (last?.isConnected && !(last instanceof HTMLButtonElement && last.disabled)) last.focus({ preventScroll: true })
      else galleryRef.current?.focus({ preventScroll: true })
    }
    restore()
    const frame = requestAnimationFrame(restore)
    return () => cancelAnimationFrame(frame)
  }, [isCovered])

  // 마지막 장에 도착해 방금 사용한 화살표가 비활성화되어도 키보드 탐색을 잃지 않는다.
  useLayoutEffect(() => {
    if (isCovered || isPending) return
    const last = lastFocus.current
    if (!(last instanceof HTMLButtonElement) || !last.disabled || !galleryRef.current?.contains(last)) return
    if (document.activeElement !== last && document.activeElement !== document.body) return
    const available = galleryRef.current.querySelector<HTMLButtonElement>('.lookbook-editorial-arrow:not(:disabled)')
    const target = available ?? galleryRef.current
    target.focus({ preventScroll: true })
  }, [activeIndex, isFetchingNextPage, hasNextPage, isCovered, isPending])

  useEffect(() => {
    if (isCovered || isPending || !active || prefetchedCount.current === outfits.length
      || !hasNextPage || isFetchingNextPage || isFetchNextPageError || activeIndex < outfits.length - 2) return
    // 같은 길이의 페이지에서는 한 번만 자동 요청한다. 실패·추가 결과가 없으면 이용자가 다시 시도할 수 있다.
    prefetchedCount.current = outfits.length
    onLoadMore()
  }, [active, activeIndex, outfits.length, isCovered, isPending, hasNextPage, isFetchingNextPage, isFetchNextPageError, onLoadMore])

  useEffect(() => {
    if (!pendingNextId.current) return
    if (pendingNextId.current !== active?.id || (isFetchNextPageError && !isFetchingNextPage)) {
      pendingNextId.current = null
      return
    }
    if (!isCovered && !isPending && next && !isMoving()) {
      pendingNextId.current = null
      move(1)
    } else if (!hasNextPage && !next) pendingNextId.current = null
  }, [active?.id, next, hasNextPage, isCovered, isPending, isFetchNextPageError, isFetchingNextPage, move, isMoving, idleVersion])

  const canMoveNext = Boolean(next || hasNextPage)
  const isLoadingNext = !next && isFetchingNextPage
  const nextLabel = next ? '다음 코디' : isFetchNextPageError && hasNextPage ? '다음 코디 다시 시도' : '다음 코디 불러오기'
  const navigate = (direction: -1 | 1) => {
    if (isCovered || isPending || (direction === 1 && isLoadingNext)) return
    move(direction)
  }
  const jumpTo = (index: number) => {
    const outfit = outfits[index]
    if (!outfit || index === activeIndex || isCovered || isPending || isMoving()) return
    if (Math.abs(index - activeIndex) === 1) navigate(index > activeIndex ? 1 : -1)
    else onActiveChange(outfit.id)
  }
  const actOnActive = (action: (outfit: SavedOutfit) => void) => {
    if (active && !isCovered && !isPending && !isMoving()) action(active)
  }

  return (
    <section ref={galleryRef} className="lookbook-editorial-gallery" aria-label="코디북 화보" tabIndex={-1}
      inert={isCovered || isPending}
      onFocusCapture={(event) => { if (event.target instanceof HTMLElement) lastFocus.current = event.target }}
      onKeyDown={(event) => {
        if (isCovered || isPending) return
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          onClose()
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault()
          navigate(event.key === 'ArrowLeft' ? -1 : 1)
        }
      }}>
        {!active ? <p className="lookbook-editorial-empty">조건에 맞는 코디가 없어요.</p> : <>
          <div
            ref={stageRef}
            className="lookbook-editorial-stage"
            aria-label="좌우로 스와이프하여 코디 탐색"
            data-has-next={Boolean(next)}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            onLostPointerCapture={onLostPointerCapture}
            onDragStart={(event) => event.preventDefault()}
          >
            {next && <div className="lookbook-editorial-back-sheet" aria-hidden="true"><span>LOOK {formatPage(activeIndex + 2)}</span></div>}
            {previous && <EditorialSlide key={previous.id} outfit={previous} items={items} viewMode={viewMode} wearSummary={wearSummaries.get(previous.id)} index={activeIndex - 1} offset={-1} />}
            <EditorialSlide key={active.id} outfit={active} items={items} viewMode={viewMode} wearSummary={wearSummaries.get(active.id)} index={activeIndex} offset={0} />
            {next && <EditorialSlide key={next.id} outfit={next} items={items} viewMode={viewMode} wearSummary={wearSummaries.get(next.id)} index={activeIndex + 1} offset={1} />}
          </div>
          <nav className="lookbook-editorial-nav" aria-label="화보 탐색">
            <button type="button" className="lookbook-editorial-arrow" aria-label="이전 코디" disabled={!previous} onClick={() => navigate(-1)}>
              <ChevronLeft size={21} aria-hidden="true" />
            </button>
            <div className="lookbook-editorial-progress-container">
              <span className="lookbook-editorial-page-count" aria-hidden="true">{formatPage(activeIndex + 1)} / {formatPage(total)}</span>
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
                  : <><span className="lookbook-editorial-nav-note" aria-hidden="true">좌우로 넘겨보기</span><span className="sr-only" role="status">{active.name} · {activeIndex + 1} / {total}</span></>}
            </div>
            <button type="button" className="lookbook-editorial-arrow" aria-label={nextLabel} disabled={!canMoveNext || isLoadingNext} onClick={() => navigate(1)}>
              {isLoadingNext ? <LoaderCircle size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <ChevronRight size={21} aria-hidden="true" />}
            </button>
          </nav>
        </>}
      {active && <footer className="lookbook-editorial-footer">
        <div className="lookbook-editorial-actions">
          <button type="button" className="lookbook-editorial-detail" onClick={() => actOnActive(onDetail)}>상세 보기</button>
          <button type="button" className="lookbook-editorial-assign" disabled={!canAssign} onClick={() => actOnActive(onAssign)}>
            <CalendarPlus size={17} aria-hidden="true" /> 플래너에 담기
          </button>
          {!canAssign && <p className="col-span-2 text-[11px] text-muted text-center">삭제되었거나 확인할 수 없는 옷이 있어요. 상세에서 코디 구성을 수정해주세요.</p>}
        </div>
      </footer>}
    </section>
  )
}
