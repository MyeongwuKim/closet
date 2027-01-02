import type { WardrobeItem } from '@closet/types'
import { ArrowLeftRight, ChevronRight, LockKeyhole, MessageSquarePlus, Undo2, X } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { ClosetItemVisual } from '../../../closet/components/ClosetItemVisual'
import { useOutfitChangeSuggestions, type ReplacementContext } from '../../api/outfitReplacements'
import { canSuggestWardrobeItem, replaceConversationItem, requestForChoice, type ConversationChoice } from '../../utils/conversationOutfit'
import { parseConversationReplacement } from '../../utils/conversationReplacement'
import { splitRecommendationSummary } from '../../utils/recommendationText'
import { formatRecommendationHeadline } from '../../utils/todayOutfitRecommendation'
import { OutfitPalette, type ConversationTurn } from './ConversationConfirmation'
import { ConversationReplacementPicker, type Swap } from './ConversationReplacementPicker'
import { getStylingPoint } from './selectionCriteria'
import { ConversationThread } from './ConversationThread'
import { ConversationComposer } from './steps/ConversationComposer'

interface ResultProps {
  turn: ConversationTurn
  selection: ConversationChoice
  choices: ConversationChoice[]
  wardrobe: WardrobeItem[]
  context: ReplacementContext
  disabled: boolean
  onChoice: (index: number) => void
  onChange: (index: number, next: ConversationChoice) => void
  onDetails: () => void
  onEdit: () => void
}

/** 이미 받은 조합과 옷 한 벌 교체는 여기서 처리하고 전체 변경만 다시 승인받는다. */
export function ConversationResult({ turn, selection, choices, wardrobe, context, disabled, onChoice, onChange, onDetails, onEdit }: ResultProps) {
  const [writing, setWriting] = useState(false)
  const [swap, setSwap] = useState<Swap>()
  const [note, setNote] = useState<string>()
  const start = useRef<{ x: number; y: number } | null>(null)
  const scope = turn.selection ? undefined : choices[0]?.conversationScope
  const previous = scope === 'new' || turn.request.startsContext ? undefined : turn.previous
  const index = choices.findIndex(choice => choice.items === selection.items)
  const request = turn.request
  const opener = useRef<HTMLButtonElement>(null)
  const photos = useRef<HTMLDivElement>(null)
  const restoreFocus = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (swap || !restoreFocus.current) return
    const target = Array.from(photos.current?.querySelectorAll('button') ?? [])
      .find(button => button.dataset.item === restoreFocus.current && !button.disabled)
    restoreFocus.current = null
    const focus = target ?? opener.current
    focus?.focus({ preventScroll: true })
  }, [swap, selection])
  const active = { request, choices, index }
  const lockedItem = (id: string) => request.pinned.includes(id) || request.directItemIds?.includes(id) || request.filters.requiredItemIds.includes(id)
  const currentRequest = requestForChoice(request, selection)
  const itemIds = selection.items.map(item => item.id)
  const suggestions = useOutfitChangeSuggestions(context, currentRequest.filters, itemIds, itemIds.filter(lockedItem))
  // 서버가 비교한 옷이 현재 옷장에 남아 있고, 바꾸려는 자리도 그대로일 때만 바로 적용한다.
  const available = context.ready && suggestions.isSuccess && !suggestions.isFetching ? suggestions.data : []
  const changes = available.flatMap(({ label, targetItemId, replacement }) => {
    if (lockedItem(targetItemId) || !itemIds.includes(targetItemId) || itemIds.includes(replacement.itemId)) return []
    const item = wardrobe.find(candidate => candidate.id === replacement.itemId && canSuggestWardrobeItem(candidate, context.date))
    return item ? [{ label, targetItemId, item, replacement }] : []
  })
  const selectable = (choice: ConversationChoice) => request.pinned.every(id => choice.items.some(item => item.id === id))
  function choose(next: number) {
    if (disabled || !choices[next] || !selectable(choices[next])) return
    setNote(undefined)
    onChoice(next)
  }
  function send(text: string) {
    const change = parseConversationReplacement(text, active, wardrobe)
    if (!change) return turn.onSend(text, active)
    setWriting(false)
    if (change.kind === 'notice') return setNote(change.note)
    setNote(undefined)
    restoreFocus.current = 'composer'
    setSwap(change)
  }
  function changeChoice(next: ConversationChoice) {
    const targetIndex = swap?.index ?? index
    const before = choices[targetIndex]
    restoreFocus.current = next.items.find(item => !before.items.some(old => old.id === item.id))?.id ?? 'composer'
    setSwap(undefined)
    setNote(undefined)
    onChange(targetIndex, next)
  }

  const undo = selection.changes?.previous
  // 선택지를 비교하는 동안 카드와 제목, 요약의 높이를 유지한다. 한 코디에 대한 답변은 그대로 읽을 수 있다.
  const comparing = choices.length > 1
  const styling = getStylingPoint(selection, Boolean(request.directItemIds?.length && !previous))
  const summary = comparing ? splitRecommendationSummary(selection.summary).lead : selection.summary
  return <>
    <ConversationThread leadIn={turn.leadIn} message={turn.message} turnId={turn.turnId} history={turn.history}
      requestAction={<button ref={opener} type="button" aria-label="이 코디에 요청 추가" title="이 코디에 요청 추가"
        className="-my-1 grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-canvas"
        onClick={() => setWriting(!writing)} disabled={disabled} aria-expanded={writing}>
        <MessageSquarePlus size={17} />
      </button>}>
      <div className="flex min-h-8 items-center justify-between gap-1 text-xs [@media(max-height:610px)]:min-h-6">
        <span className="font-bold">{scope === 'new' ? '새 코디' : scope === 'continue' ? '이어서 추천한 코디' : '추천 코디'} {choices.length}개</span>
        <div className="flex items-center gap-2">
          {undo && <button type="button" onClick={() => changeChoice(undo)} disabled={disabled} className="-my-1 flex min-h-10 items-center gap-1 font-bold text-accent [@media(max-height:610px)]:-my-2"><Undo2 size={15} />되돌리기</button>}
          <OutfitPalette items={selection.items} />
        </div>
      </div>
      {choices.length > 1 && <div role="group" aria-label="추천 코디 선택" className="flex gap-1.5">
        {choices.map((choice, i) => <button key={i} type="button" disabled={disabled || !selectable(choice)} aria-pressed={i === index}
          onClick={() => choose(i)} className="min-h-11 flex-1 rounded-xl bg-canvas text-sm font-bold aria-pressed:bg-ink aria-pressed:text-white disabled:opacity-50">
          코디 {i + 1}
        </button>)}
      </div>}
      {(note || turn.note) && <p role="status" className="rounded-xl bg-sage px-3 py-2 text-xs font-medium text-accent">{note || turn.note}</p>}
      {choices[0]?.source === 'fallback' && <p className="text-xs leading-5 text-muted">AI 응답을 받지 못해 기본 조합을 보여드려요. 사용권은 차감되지 않았어요.</p>}
      <div className="touch-pan-y touch-pinch-zoom" onTouchStart={event => {
        const point = event.touches[0]
        start.current = event.touches.length === 1 ? { x: point.clientX, y: point.clientY } : null
      }} onTouchEnd={event => {
        const from = start.current
        start.current = null
        if (!from) return
        const point = event.changedTouches[0]
        const dx = point.clientX - from.x
        if (Math.abs(dx) > 52 && Math.abs(dx) > Math.abs(point.clientY - from.y) * 2) choose(index - Math.sign(dx))
      }}>
        <div className="outfit-chat-card mt-2 rounded-2xl border border-line px-3 pt-3 [@media(max-height:610px)]:mt-1 [@media(max-height:610px)]:pt-1.5">
          <h2 aria-live="polite" className={`text-[15px] font-bold ${comparing ? 'truncate' : 'break-keep wrap-anywhere'}`}>{formatRecommendationHeadline(selection.headline)}</h2>
          <div ref={photos} className="mt-3 flex gap-1.5 [@media(max-height:610px)]:mt-1.5" role="group" aria-label="옷별 교체">
            {selection.items.map(item => {
              const locked = lockedItem(item.id)
              return <button type="button" key={item.id} data-item={item.id} disabled={disabled || locked}
                aria-label={item.name + (locked ? ' 고정' : ' 바꾸기')} aria-haspopup={locked ? undefined : 'dialog'}
                onClick={() => setSwap({ kind: 'swap', index, targetItemId: item.id })} className="min-w-0 flex-1 text-left">
                <span className="relative flex h-[clamp(4rem,11dvh,6.5rem)] items-center justify-center overflow-hidden rounded-xl bg-canvas">
                  <ClosetItemVisual item={item} compact={selection.items.length > 3} />
                  <span className="absolute right-1 bottom-1 grid size-6 place-items-center rounded-full bg-surface text-accent shadow-sm">
                    {locked ? <LockKeyhole size={13} /> : <ArrowLeftRight size={14} />}
                  </span>
                </span>
                <span className="mt-1.5 block truncate text-xs font-semibold" title={item.name}>{item.name}</span>
              </button>
            })}
          </div>
          {styling ? (
            <section className="my-3">
              <h3 className="text-sm font-bold">스타일링 포인트</h3>
              <p className="mt-1.5 break-keep text-sm leading-6 text-ink/85 wrap-anywhere">{styling}</p>
            </section>
          ) : styling === undefined && (
            <p className={`my-2 text-sm leading-[1.55] break-keep wrap-anywhere [@media(max-height:610px)]:my-1 [@media(max-height:610px)]:line-clamp-2 [@media(max-height:610px)]:leading-5 ${comparing ? 'h-[3.1em] line-clamp-2 [@media(max-height:610px)]:h-10' : ''}`}>{summary}</p>
          )}
          <div className="flex items-center justify-between border-t border-line text-xs font-bold text-accent">
            {styling === undefined && <button type="button" onClick={onDetails} className="flex min-h-11 items-center gap-1" aria-label="설명 전체 보기">조합 이유 더 보기 <ChevronRight size={14} /></button>}
            <button type="button" className="ml-auto min-h-11" aria-label="추천 코디 구성 변경하기" onClick={() => onEdit()}>코디 편집</button>
          </div>
        </div>
      </div>
    </ConversationThread>
    <div className={`shrink-0 pt-1 ${comparing && !writing ? 'min-h-[3.25rem]' : ''}`}>
      {writing ? <div className="flex items-center gap-1 [&>div]:min-w-0 [&>div]:flex-1">
        <ConversationComposer autoFocus onSend={send} disabled={disabled} placeholder="예) 이너만 더 밝게" />
        <button type="button" aria-label="입력 접기" className="grid size-11 shrink-0 place-items-center" onClick={() => {
          setWriting(false)
          opener.current?.focus({ preventScroll: true })
        }}><X size={18} /></button>
      </div> : <>
        {(previous || request.pinned.length > 0) && <div className="flex items-center justify-between text-xs font-semibold text-accent">
          {previous && <button type="button" className="min-h-11" onClick={() => turn.onSend('이전 코디로 복원', active)}>이전 코디</button>}
          {request.pinned.length > 0 && <button type="button" className="min-h-11" onClick={() => turn.onUnpin(active)}>고정 풀기</button>}
        </div>}
        {changes.length > 0 && <div className="flex flex-wrap gap-1.5 pb-1" role="group" aria-label="한 벌 바꾸기">
          {changes.map(({ label, targetItemId, item, replacement }) => (
            <button type="button" key={targetItemId} disabled={disabled} title={item.name}
              onClick={() => changeChoice(replaceConversationItem(selection, targetItemId, item, replacement))}
              className="min-h-11 grow rounded-xl bg-brand-secondary-soft px-2 text-[13px] max-[360px]:px-1 max-[360px]:text-xs font-semibold whitespace-nowrap text-brand-secondary-ink hover:bg-sage active:scale-[0.98] disabled:opacity-50">
              {label}
            </button>
          ))}
        </div>}
      </>}
    </div>
    {swap && <ConversationReplacementPicker choice={choices[swap.index]} request={requestForChoice(request, choices[swap.index])}
      context={context} wardrobe={wardrobe}
      swap={swap} onApply={changeChoice} onClose={() => setSwap(undefined)} />}
  </>
}
