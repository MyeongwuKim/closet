import type { WardrobeItem } from '@closet/types'
import { ArrowLeftRight, ChevronRight, LockKeyhole, PencilLine, Undo2, X } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { ClosetItemVisual } from '../../../closet/components/ClosetItemVisual'
import type { ReplacementContext } from '../../api/outfitReplacements'
import { requestForChoice, type ConversationChoice } from '../../utils/conversationOutfit'
import { parseConversationReplacement } from '../../utils/conversationReplacement'
import { formatRecommendationHeadline } from '../../utils/todayOutfitRecommendation'
import { OutfitPalette, type ConversationTurn } from './ConversationConfirmation'
import { ConversationReplacementPicker, type Swap } from './ConversationReplacementPicker'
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
  const lockedItem = (id: string) => request.pinned.includes(id) || request.directItemId === id || request.filters.requiredItemIds.includes(id)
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
  return <>
    <ConversationThread leadIn={turn.leadIn} message={turn.message} turnId={turn.turnId} history={turn.history}>
      <div className="flex min-h-8 items-center justify-between gap-1 text-xs [@media(max-height:610px)]:min-h-6">
        <span className="font-bold">{scope === 'new' ? '새 코디' : scope === 'continue' ? '이어서 추천한 코디' : '추천 코디'} {choices.length}개</span>
        <div className="flex items-center gap-2">
          {undo && <button type="button" onClick={() => changeChoice(undo)} disabled={disabled} className="flex min-h-10 items-center gap-1 font-bold text-accent"><Undo2 size={15} />되돌리기</button>}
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
        <div key={index} className="outfit-chat-card mt-2 rounded-2xl border border-line px-3 pt-3 [@media(max-height:610px)]:mt-1 [@media(max-height:610px)]:pt-1.5">
          <h2 aria-live="polite" className="text-[15px] font-bold break-keep wrap-anywhere">{formatRecommendationHeadline(selection.headline)}</h2>
          <p className="mt-1 text-xs text-muted [@media(max-height:610px)]:sr-only">{selection.items.every(item => lockedItem(item.id))
            ? '요청에 맞춰 모든 옷을 고정했어요.' : '사진을 눌러 옷 한 벌만 무료로 바꿔보세요.'}</p>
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
          <p className="my-2 text-sm leading-[1.55] break-keep wrap-anywhere [@media(max-height:610px)]:my-1 [@media(max-height:610px)]:line-clamp-2 [@media(max-height:610px)]:leading-5">{selection.summary}</p>
          <div className="flex items-center justify-between border-t border-line text-xs font-bold text-accent">
            <button type="button" onClick={onDetails} className="flex min-h-11 items-center gap-1" aria-label="설명 전체 보기">조합 이유 더 보기 <ChevronRight size={14} /></button>
            <button type="button" className="min-h-11" aria-label="추천 코디 구성 변경하기" onClick={() => onEdit()}>코디 편집</button>
          </div>
        </div>
      </div>
    </ConversationThread>
    <div className="shrink-0 pt-1">
      {writing ? <div className="flex items-center gap-1 [&>div]:min-w-0 [&>div]:flex-1">
        <ConversationComposer autoFocus onSend={send} disabled={disabled} placeholder="예) 이너만 더 밝게" />
        <button type="button" aria-label="입력 접기" className="grid size-11 shrink-0 place-items-center" onClick={() => setWriting(false)}><X size={18} /></button>
      </div> : <div className="flex flex-wrap items-center justify-evenly gap-x-2 text-xs font-semibold text-accent">
        {previous && <button type="button" className="min-h-11" onClick={() => turn.onSend('이전 코디로 복원', active)}>이전 코디</button>}
        {request.pinned.length > 0 && <button type="button" className="min-h-11" onClick={() => turn.onUnpin(active)}>고정 풀기</button>}
        <button ref={opener} type="button" onClick={() => setWriting(true)} disabled={disabled}
          className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-1 text-sm hover:bg-canvas">
          <PencilLine size={15} />변경사항 직접 입력
        </button>
      </div>}
    </div>
    {swap && <ConversationReplacementPicker choice={choices[swap.index]} request={requestForChoice(request, choices[swap.index])}
      context={context} wardrobe={wardrobe}
      swap={swap} onApply={changeChoice} onClose={() => setSwap(undefined)} />}
  </>
}
