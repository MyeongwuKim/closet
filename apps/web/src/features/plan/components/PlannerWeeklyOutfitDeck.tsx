import { useRef, useState, type ReactNode } from 'react'
import { Check, ChevronLeft, ChevronRight, Grid2X2, Layers, LockKeyhole, Sparkles, Trash2, X } from 'lucide-react'
import type { WardrobeItem } from '@closet/types'
import Stack from '../../../components/react-bits/Stack'
import { formatSeasonLabels } from '../../../constants/seasons'
import { getOutfitStyleLabel } from '../../../constants/styleOptions'
import { OutfitCardVisual } from '../../lookbook/components/OutfitCardVisual'
import { OutfitWearStatus } from '../../lookbook/components/OutfitWearStatus'
import type { OutfitWearSummary } from '../../lookbook/hooks/useOutfitWearSummaries'
import type { SavedOutfit } from '../../lookbook/types'
import type { PlanEntry } from '../data/weeklyPlan'
import { hasPlanEntryOutfit } from '../utils/plannerItems'
import { PlanOutfitStage } from './PlanOutfitStage'

type DeckCard = { kind: 'current'; id: 'current' } | { kind: 'candidate'; id: string; outfit: SavedOutfit }

interface Props {
  entry: PlanEntry
  outfits: SavedOutfit[]
  items: WardrobeItem[]
  previewId?: string
  saved: boolean
  isAssigned: (outfit: SavedOutfit) => boolean
  wearSummaries: Map<string, OutfitWearSummary>
  disabled: boolean
  hasCatalogOutfits: boolean
  onPreview: (id: string) => void
  onOpenDetail: (outfit?: SavedOutfit) => void
  onShowCurrent: () => void
  onClear: () => void
  tools: ReactNode
  filters: ReactNode
  emptyState: ReactNode
}

const currentCard: DeckCard = { kind: 'current', id: 'current' }

interface StackViewProps {
  cards: DeckCard[]
  activeId: string
  disabled: boolean
  renderCard: (card: DeckCard, showVisual?: boolean) => ReactNode
  onFocus: (card: DeckCard) => void
  onOpenDetail: (card: DeckCard) => void
}

/** React Bits의 카드 순서를 화면의 후보 ID에 연결한다. 다음·스와이프는 Stack의 실제 이동을 사용하며, 이전은 원하는 카드부터 순서를 다시 맞춘다. */
function WeeklyStackView({ cards, activeId, disabled, renderCard, onFocus, onOpenDetail }: StackViewProps) {
  const controlRef = useRef<{ next: () => void }>(null)
  const [startId, setStartId] = useState(activeId)
  const [revision, setRevision] = useState(0)
  const startIndex = Math.max(0, cards.findIndex((card) => card.id === startId))
  const order = [...cards.slice(startIndex), ...cards.slice(0, startIndex)]
  const index = Math.max(0, cards.findIndex((card) => card.id === activeId))
  // 겹쳐 보이는 카드와 방금 넘긴 카드만 실제 사진을 렌더링한다. 나머지는 덱 순서를 유지하되 사진 요청을 늘리지 않는다.
  const visibleCardIds = new Set(Array.from({ length: Math.min(4, cards.length) }, (_, offset) => cards[(index + offset) % cards.length].id))
  visibleCardIds.add(cards[(index + cards.length - 1) % cards.length].id)

  const previous = () => {
    const target = cards[(index + cards.length - 1) % cards.length]
    if (!target || disabled) return
    setStartId(target.id)
    setRevision((value) => value + 1)
    onFocus(target)
  }

  return (
    <>
      <div className="planner-week-stack-space" inert={disabled}>
        <Stack
          key={revision}
          cards={order.map((card) => renderCard(card, visibleCardIds.has(card.id)))}
          controlRef={controlRef}
          ariaLabel="주간 코디 카드 스택"
          layout="cascade"
          visible={Math.min(3, order.length)}
          spread={0.67}
          depth={0.18}
          tilt={4}
          radius={15}
          shadow={false}
          threshold={60}
          sendToBackOnClick={false}
          autoplay={false}
          onCardTap={(index) => {
            if (!disabled && order[index]) onOpenDetail(order[index])
          }}
          onChange={(nextIndex) => {
            const next = order[nextIndex]
            if (!disabled && next) onFocus(next)
          }}
          className="planner-week-look-stack"
        />
      </div>
      <div className="planner-week-stack-controls">
        <button type="button" aria-label="이전 코디" disabled={disabled || cards.length < 2} onClick={previous}>
          <ChevronLeft size={21} aria-hidden="true" />
        </button>
        <div aria-live="polite"><strong>{index + 1} / {cards.length}</strong><small>{cards.length > 1 ? '밀어서 다른 코디 보기' : '현재 착장'}</small></div>
        <button type="button" aria-label="다음 코디" disabled={disabled || cards.length < 2} onClick={() => controlRef.current?.next()}>
          <ChevronRight size={21} aria-hidden="true" />
        </button>
      </div>
    </>
  )
}

/** 날짜의 저장된 착장과 코디북 후보를 같은 사진 카드 덱에서 탐색한다. 후보를 넘기면 미리보기를 바꾸고 카드를 누르면 상세 보기를 부모에 요청한다. 저장은 부모에 맡긴다. */
export function PlannerWeeklyOutfitDeck({
  entry, outfits, items, previewId, saved, isAssigned, wearSummaries, disabled, hasCatalogOutfits,
  onPreview, onOpenDetail, onShowCurrent, onClear, tools, filters, emptyState,
}: Props) {
  const [mode, setMode] = useState<'stack' | 'list'>('stack')
  const [resetVersion, setResetVersion] = useState(0)
  const hasOutfit = hasPlanEntryOutfit(entry)
  const worn = Boolean(entry.wornAt)
  const cards: DeckCard[] = [
    ...(hasOutfit ? [currentCard] : []),
    ...(!worn ? outfits.map((outfit): DeckCard => ({ kind: 'candidate', id: `candidate:${outfit.id}`, outfit })) : []),
  ]
  const activeId = previewId && !worn ? `candidate:${previewId}` : hasOutfit ? currentCard.id : cards[0]?.id
  const activeCard = cards.find((card) => card.id === activeId) ?? cards[0]
  const isPreview = activeCard?.kind === 'candidate'
  const dateLabel = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' }).format(new Date(`${entry.date}T00:00:00`))
  // 날짜·필터·정렬·서버 저장으로 카드 순서가 바뀌면 이전 인덱스의 다른 코디를 미리보기로 해석하지 않도록 Stack을 재구성한다.
  const stackKey = JSON.stringify([cards.map((card) => card.id), saved, resetVersion])
  const focusCard = (card: DeckCard) => {
    // 초기 마운트나 덱 재구성에서 이미 앞에 있는 카드가 보고되면 저장 완료 상태를 지우지 않는다.
    if (disabled || worn || card.id === activeCard?.id) return
    if (card.kind === 'current') onShowCurrent()
    else onPreview(card.outfit.id)
  }
  const openDetail = (card: DeckCard) => {
    if (!disabled) onOpenDetail(card.kind === 'candidate' ? card.outfit : undefined)
  }
  const returnToCurrent = () => {
    onShowCurrent()
    setResetVersion((value) => value + 1)
  }

  const renderCard = (card: DeckCard, showVisual = true) => {
    const outfit = card.kind === 'candidate' ? card.outfit : undefined
    const name = outfit?.name ?? (entry.title || '저장한 코디')
    return (
      <article key={card.id} className="planner-week-look-card">
        <div className="planner-week-look-photo">
          {showVisual && (outfit ? <OutfitCardVisual outfit={outfit} items={items} className="planner-week-look-visual" />
            : <PlanOutfitStage entry={entry} items={items} />)}
          {outfit?.previewImageUrl && <span className="planner-week-look-ai"><Sparkles size={11} aria-hidden="true" /> AI 룩북</span>}
        </div>
        <div className="planner-week-look-caption">
          <span className="planner-week-look-number">{card.kind === 'current' ? 'CURRENT LOOK' : `LOOK ${String(outfits.findIndex((candidate) => candidate.id === outfit?.id) + 1).padStart(2, '0')}`}</span>
          <strong title={name}>{name}</strong>
          <span className="planner-week-look-meta">{outfit
            ? [getOutfitStyleLabel(outfit.style), formatSeasonLabels(outfit.seasons), `${outfit.layers.length}벌`].filter(Boolean).join(' · ')
            : [entry.outfitStyle ? getOutfitStyleLabel(entry.outfitStyle) : null, `${entry.itemIds.length}벌`, worn ? '착용 완료' : '현재 배정'].filter(Boolean).join(' · ')}</span>
          {outfit && <OutfitWearStatus summary={wearSummaries.get(outfit.id)} compact />}
        </div>
      </article>
    )
  }

  return (
    <section className="planner-week-deck" aria-label="선택 날짜 착장">
      <div className="planner-week-date-context">
        <div className="min-w-0">
          <h2>{dateLabel}</h2>
          <p>{worn ? '착용 완료 · ' : hasOutfit ? '현재 배정 · ' : ''}{hasOutfit ? entry.title || '저장한 코디' : '코디 미정'}</p>
        </div>
        {!worn && hasCatalogOutfits && <div className="planner-week-date-tools">
          {tools}
          <button type="button" disabled={disabled || !cards.length} className="planner-week-list-toggle"
            onClick={() => setMode((value) => value === 'stack' ? 'list' : 'stack')}>
            {mode === 'stack' ? <Grid2X2 size={17} aria-hidden="true" /> : <Layers size={17} aria-hidden="true" />}
            {mode === 'stack' ? '전체 목록' : '카드 보기'}
          </button>
        </div>}
      </div>
      {!worn && hasCatalogOutfits && filters}
      {worn && <p className="planner-week-worn-message"><LockKeyhole size={15} aria-hidden="true" /> 코디를 바꾸거나 비우려면 날짜 상세에서 먼저 착용을 취소해주세요.</p>}
      {activeCard ? (
        <>
          <div className="planner-week-deck-toolbar">
            <span aria-live="polite" className="planner-week-deck-status">
              {worn ? <><LockKeyhole size={13} aria-hidden="true" /> 착용 완료</> : isPreview ? '착장 미리보기' : <><Check size={14} aria-hidden="true" /> {saved ? '배정 완료' : '이 날짜의 착장'}</>}
            </span>
            <div className="planner-week-deck-actions">
              {!worn && <span className="planner-week-card-count">{hasOutfit ? "카드" : "코디"} {cards.length}개</span>}
              {!worn && hasOutfit && (isPreview ? (
                <button type="button" aria-label="미리보기 취소" title="미리보기 취소" disabled={disabled} onClick={returnToCurrent}><X size={18} aria-hidden="true" /></button>
              ) : (
                <button type="button" aria-label="코디 비우기" title="코디 비우기" disabled={disabled} onClick={onClear}><Trash2 size={18} aria-hidden="true" /></button>
              ))}
            </div>
          </div>
          {mode === 'list' && !worn ? (
            <div className="planner-week-look-list" role="group" aria-label="배정할 코디 목록">
              {cards.map((card) => <button type="button" key={card.id}
                className="planner-week-look-list-item" aria-pressed={card.id === activeCard.id}
                aria-label={card.kind === 'current' ? `현재 배정된 ${entry.title || '코디'}` : card.outfit.name}
                disabled={disabled} onClick={() => { focusCard(card); setMode('stack'); openDetail(card) }}>
                {renderCard(card)}
                {card.id === activeCard.id && <span className="planner-week-list-selected"><Check size={15} aria-hidden="true" /></span>}
                {card.kind === 'candidate' && card.id !== activeCard.id && isAssigned(card.outfit) && <span className="planner-week-list-assigned">현재 배정과 같은 구성</span>}
              </button>)}
            </div>
          ) : worn || cards.length === 1 && activeCard.kind === 'current' ? (
            <button type="button" className="planner-week-single-card block" aria-label={`${entry.title || '저장한 코디'} 코디 상세 보기`} disabled={disabled} onClick={() => openDetail(activeCard)}>{renderCard(activeCard)}</button>
          ) : (
            <WeeklyStackView key={stackKey} cards={cards} activeId={activeCard.id} disabled={disabled} onFocus={focusCard} onOpenDetail={openDetail} renderCard={renderCard} />
          )}
        </>
      ) : null}
      {!worn && outfits.length === 0 && emptyState}
    </section>
  )
}
