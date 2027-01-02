import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react'
import { CollectionFilterButton } from '../../../components/CollectionFilterDrawer'
import { SeasonFilter } from '../../../components/SeasonFilter'
import { trapDialogFocus } from '../../../lib/dialogFocus'
import { StudioColorCandidates } from '../contexts/StudioColorCandidates'
import { useStudioWardrobeDrag } from '../hooks/useStudioWardrobeDrag'
import { useStudioWardrobeFilters } from '../hooks/useStudioWardrobeFilters'
import type { OutfitWardrobeItem } from '../types'
import type { OutfitColorFilter } from './OutfitItemBrowser'
import { OutfitMiniLook } from './OutfitMiniLook'
import { OutfitSubcategoryChips } from './OutfitSubcategoryChips'
import { StudioChips, StudioWardrobeFilters } from './StudioWardrobeFilters'
import { StudioCards, StudioWardrobeGrid } from './StudioWardrobeGrid'
import './OutfitStylingLayout.css'
import './StudioWardrobe.css'

interface Props extends StudioCards {
  title: string
  selectedItems: OutfitWardrobeItem[]
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
  action?: ReactNode
  colorFilter?: OutfitColorFilter | null
  onClearColor?: () => void
  children?: ReactNode
  footer?: ReactNode
  onOpenCloset?: () => void
}

/** 코디를 편집하는 모든 화면에서 같은 옷장 상태를 유지하고, 선택과 반영 여부는 각 편집기가 결정한다. */
export function StudioWardrobe({
  title, selectedItems, expanded, onExpandedChange, action, children, colorFilter, onClearColor, footer, onOpenCloset, ...cards
}: Props) {
  const filters = useStudioWardrobeFilters(cards.items, colorFilter, onClearColor)
  const { values, change, visible: filtered, compactChips, chips, pending, failed } = filters
  const [order, setOrder] = useState('default')
  // 필터 결과를 복사해 정렬하고, 기록이 없는 옷은 오래 안 입은 순에서 먼저 보여준다.
  const visible = order === 'default' ? filtered : [...filtered].sort((a, b) => {
    if (order === 'count') return a.wearCount - b.wearCount
    const byDate = (a.lastWornAt ?? '').localeCompare(b.lastWornAt ?? '')
    return order === 'oldest' ? byDate : -byDate
  })
  const sortControl = (
    <select aria-label="옷 정렬" value={order} onChange={event => setOrder(event.target.value)}>
      <option value="default">기본순</option>
      <option value="oldest">오래 안 입은 순</option>
      <option value="count">적게 입은 순</option>
      <option value="latest">최근에 입은 순</option>
    </select>
  )
  const [search, setSearch] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)
  const [previousTitle, setPreviousTitle] = useState(title)
  const recommended = expanded && colorFilter?.source === 'recommendation'
  const [wasRecommended, setWasRecommended] = useState(false)
  // 칸을 바꿀 때 이전 종류에 종속된 조건만 지우고, 추천 색상의 결과가 없으면 조건을 바로 조정한다.
  if (title !== previousTitle) {
    setPreviousTitle(title)
    change({ query: '', subcategory: 'all' })
    setSearch(false)
  }
  if (recommended !== wasRecommended) {
    setWasRecommended(recommended)
    if (recommended && !visible.length && !pending) setFilterOpen(true)
  }
  const panelId = useId()
  const panel = useRef<HTMLElement>(null)
  const [columns, setColumns] = useState(3)
  const draggable = !footer && !children
  const { dialog, quick: quickRef, preview } = useStudioWardrobeDrag(expanded, draggable && !filterOpen, onExpandedChange)
  const filterButton = useRef<HTMLButtonElement>(null)
  const quickHeader = useRef<HTMLDivElement>(null)
  const expandButton = useRef<HTMLButtonElement>(null)
  const searchButton = useRef<HTMLButtonElement>(null)
  const categories = [...new Set(cards.items.flatMap(item => item.subcategory?.trim() || []))]

  function closeFilters() {
    setFilterOpen(false)
    requestAnimationFrame(() => filterButton.current?.focus({ preventScroll: true }))
  }
  function closeSearch() {
    setSearch(false)
    requestAnimationFrame(() => searchButton.current?.focus({ preventScroll: true }))
  }

  function restoreFocus(opener: Element | null) {
    if (document.activeElement !== document.body) return
    if (opener instanceof HTMLElement && opener.isConnected && opener !== document.body) opener.focus({ preventScroll: true })
    else expandButton.current?.focus({ preventScroll: true })
  }

  // 포털이 닫히면 보드의 호출 지점으로 복귀한다. 열려 있는 동안에는 외부 편집기의 Escape와 Tab 처리를 막는다.
  useLayoutEffect(() => {
    if (!expanded) return
    const opener = document.activeElement
    dialog.current?.querySelector('button')?.focus({ preventScroll: true })
    return () => {
      requestAnimationFrame(() => restoreFocus(opener))
    }
  }, [expanded, dialog])
  useLayoutEffect(() => {
    if (!expanded && !filterOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [expanded, filterOpen])
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.isComposing) return
      if (event.key === 'Tab' && (filterOpen || expanded)) {
        event.stopImmediatePropagation()
        trapDialogFocus(event, filterOpen ? panel.current : dialog.current)
      }
      if (event.key !== 'Escape') return
      if (!filterOpen && !expanded && (!search || !(event.target instanceof Node) || !quickHeader.current?.contains(event.target))) return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (filterOpen) closeFilters()
      else if (expanded) onExpandedChange(false)
      else if (values.query) change({ query: '' })
      else closeSearch()
    }
    window.addEventListener('keydown', handleKey, true)
    return () => window.removeEventListener('keydown', handleKey, true)
  }, [dialog, expanded, filterOpen, search, change, values.query, onExpandedChange])

  const button = (full: boolean) => <CollectionFilterButton label="옷장 필터" buttonRef={full === expanded ? filterButton : null} count={chips.length + Number(!expanded && !!values.season)}
    isOpen={filterOpen} panelId={panelId} onOpen={() => setFilterOpen(true)} />
  const input = (full: boolean) => <div className="studio-wardrobe-search">
    <Search size={18} aria-hidden="true" />
    <input type="search" value={values.query} aria-label={full ? '옷장 검색' : '빠른 선택 검색어'} autoFocus={!full && !expanded}
      placeholder="이름·색상·브랜드·태그 검색" onChange={event => change({ query: event.target.value })} />
    {!full && <button type="button" aria-label="빠른 검색 닫기" onClick={closeSearch}><X size={17} /></button>}
  </div>
  const empty = !visible.length && <div className="studio-wardrobe-empty" role="status">
    {failed ? <>착용 기록을 불러오지 못했어요.<button type="button" onClick={filters.retry}>다시 시도</button></>
      : pending ? '착용 기록 확인 중…' : compactChips.length ? '조건에 맞는 옷이 없어요.' : '고를 수 있는 옷이 없어요.'}
    {!cards.items.length && !compactChips.length && onOpenCloset && <button type="button" onClick={onOpenCloset}>옷장에 추가하기</button>}
    {compactChips.length > 0 && <button type="button" onClick={() => filters.reset(true)}>필터 초기화</button>}
  </div>
  const quick = <section ref={quickRef} className="studio-quick" aria-label="옷장 빠른 선택" aria-hidden={expanded} inert={expanded || filterOpen}>
    <div className="studio-quick-heading" ref={quickHeader}>
      {search ? input(false) : <>
        <button type="button" ref={expandButton} onClick={() => onExpandedChange(true)} aria-label="옷장 펼치기">
          <strong aria-live="polite" className="truncate">{cards.actionLabel === '바꾸기' ? title + ' 교체' : title === '전체' ? '내 옷장' : '내 옷장 · ' + title}</strong>
          <span>전체 보기</span><ChevronUp size={14} />
        </button>
        <button type="button" ref={searchButton} className="studio-search-trigger" aria-label="옷장 빠른 검색" onClick={() => setSearch(true)}><Search size={17} /></button>
      </>}
      {button(false)}
      {!search && !expanded && action}
    </div>
    <StudioChips chips={search ? compactChips.filter(chip => chip.id !== 'query') : compactChips} />
    <div key={title} className="studio-quick-rail scrollbar-hidden">
      {empty || <StudioCards {...cards} compact items={visible.slice(0, 12)} />}
      {visible.length > 12 && <button type="button" onClick={() => onExpandedChange(true)}>전체 {visible.length}개 보기</button>}
    </div>
  </section>

  return <>
    {(!expanded || draggable) && (children ? <StudioColorCandidates.Provider value={filters.candidates}>{children}</StudioColorCandidates.Provider> : quick)}
    {preview && createPortal(<div className="fixed inset-0 z-[109] bg-ink/35" aria-hidden="true" />, document.body)}
    {(expanded || preview) && createPortal(
      <section role="dialog" aria-modal="true" aria-label={title === '받쳐 입는 옷' ? title + ' 선택' : title + ' 옷 선택'}
        ref={dialog} className={draggable ? 'studio-wardrobe studio-draggable' : 'studio-wardrobe classification-page-enter'}
        aria-hidden={!expanded} inert={!expanded || filterOpen}>
        <div className="studio-wardrobe-body">
          <header className="studio-wardrobe-heading">
            <button type="button" aria-label="옷장 닫기" onClick={() => onExpandedChange(false)}><ChevronDown size={21} /></button>
            <h2 className="truncate">{title} {cards.actionLabel === '바꾸기' ? '바꾸기' : '고르기'}</h2>
            {recommended
              ? <button type="button" className="min-h-11 text-xs font-semibold text-accent" onClick={() => onExpandedChange(false)}>추천 색상으로</button>
              : expanded && action}
          </header>
          <OutfitMiniLook showWear items={selectedItems} />
          <div className="flex shrink-0 items-center gap-2">{input(true)}{button(true)}</div>
          <SeasonFilter value={values.season} presentation="closet" onChange={season => change({ season })} />
          <OutfitSubcategoryChips options={categories} value={values.subcategory} label={title} onChange={subcategory => change({ subcategory })} />
          <StudioChips chips={chips} />
          <StudioWardrobeGrid sortControl={sortControl} columns={columns} setColumns={setColumns} {...cards} items={visible} empty={empty} />
          {footer ?? <p className="studio-wardrobe-caption">옷을 누르면 <b>코디에 바로 적용</b>돼요.</p>}
        </div>
      </section>, document.body)}
    {filterOpen && createPortal(<div className="studio-filter-overlay" data-expanded={expanded}>
      <StudioWardrobeFilters panelRef={panel} id={panelId} expanded={expanded} items={cards.items} filters={filters} close={closeFilters} />
    </div>, document.body)}
  </>
}
