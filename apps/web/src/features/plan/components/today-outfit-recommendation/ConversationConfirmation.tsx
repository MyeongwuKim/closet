import type { Approval } from '../../hooks/useConversationApproval'
import type { WardrobeItem, WeatherSnapshot } from '@closet/types'
import { seasonLabels } from '../../../../constants/seasons'
import { ClosetItemVisual } from '../../../closet/components/ClosetItemVisual'
import type { OutfitRequest, OutfitSelection } from '../../utils/conversationOutfit'
import { ConversationComposer } from './steps/ConversationComposer'
import { ConversationThread, type ThreadProps } from './ConversationThread'

export interface ConversationTurn extends Omit<ThreadProps, 'children'> {
  tomorrow: boolean
  forecast: WeatherSnapshot | null
  request: OutfitRequest
  selection?: OutfitSelection
  previous?: OutfitSelection
  note?: string
  onSend: (message: string, selection?: OutfitSelection) => void
  onEdit: () => void
  onPick: (id: string) => void
  onUnpin: (selection: OutfitSelection) => void
}

export function OutfitPalette({ items }: { items: WardrobeItem[] }) {
  const colors = items.filter(item => item.colorMode !== 'patterned' && item.colorMode !== 'multicolor' && /^#[0-9a-f]{6}$/i.test(item.colorHex))
  return <span className="inline-flex shrink-0 -space-x-1.5">
    {colors.map(item => <span key={item.id} role="img" aria-label={item.colorName}
      className="size-5 rounded-full border border-surface shadow-sm" style={{ backgroundColor: item.colorHex }} />)}
  </span>
}

/** 응답을 기다리는 동안에도 요청과 입력창은 확인 카드와 같은 자리에 둔다. */
export function ConversationReply({ status, children, onSend, ...thread }: ThreadProps & {
  status?: string
  onSend?: (text: string) => void
}) {
  return <section className="flex h-full flex-col gap-2 pb-[env(safe-area-inset-bottom)]">
    <ConversationThread {...thread}>
      <div className="flex items-center gap-2 py-1.5 text-xs font-semibold">
        <span className="grid size-8 place-items-center rounded-full bg-ink font-serif text-lg text-surface" aria-hidden>w.</span> 웨어룸
      </div>
      {status && <p role="status" className="flex w-fit items-center gap-2 rounded-2xl rounded-tl bg-canvas px-3 py-2.5 text-sm">
        {status}
        <span aria-hidden className="flex gap-1 text-accent">
          {[0, 1, 2].map(dot => <span key={dot} className="ai-outfit-loading-dot size-1 rounded-full bg-current" />)}
        </span>
      </p>}
      {children}
    </ConversationThread>
    <ConversationComposer disabled={!onSend} onSend={text => onSend?.(text)} placeholder={status ? '코디 요청' : '바꾸고 싶은 조건이 있나요?'} />
  </section>
}

/** 전송한 문장과 실제 적용할 조건을 함께 보여 준다. 같은 조건의 다른 옷은 선택 사항이다. */
export function ConversationConfirmation({ turn, approval, items }: { turn: ConversationTurn; approval: Approval; items: WardrobeItem[] }) {
  const { labels, season, candidates, filters } = turn.request
  const selected = filters.requiredItemIds.flatMap(id => items.find(item => item.id === id) ?? [])
  const question = turn.previous
    ? '이전 코디에서 이렇게 바꿔 볼까요?'
    : selected.length ? '이 옷에 어울리는 조합을 찾아볼까요?' : '옷장에서 코디를 골라볼까요?'
  return <ConversationReply leadIn={turn.leadIn} message={turn.message} history={turn.history} turnId={turn.turnId} onSend={text => turn.onSend(text)}>
    <p className="mb-3 w-fit rounded-2xl rounded-tl bg-canvas px-3 py-2.5 text-sm">{question}</p>
    <div className="outfit-chat-card rounded-2xl border border-line p-3.5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h3 className="break-keep font-semibold wrap-anywhere">{[turn.tomorrow ? '내일' : '오늘', ...labels, seasonLabels[season]].join(' · ')}</h3>
        <OutfitPalette items={selected} />
      </div>
      {turn.request.leadIn?.map((line, index) => <p key={index} className="mt-1 text-xs leading-5 text-muted wrap-anywhere">함께 반영할 요청 · {line}</p>)}
      {filters.mood === 'masculine' && <p className="mt-1 break-keep text-xs leading-5 text-muted">직선적인 핏이나 재킷처럼 각이 잡힌 옷을 우선해요.</p>}
      {turn.forecast ? <p className="mt-1 text-xs text-muted">{turn.forecast.summary} · 체감 {turn.forecast.apparentTemperatureC}°C</p>
        : turn.tomorrow && <p className="mt-1 text-xs text-muted">내일 예보 없이 계절 기준으로 추천해요.</p>}
      {selected.length > 0 && <p className="mt-1 text-xs leading-5 text-muted">포함할 옷 · {selected.map(item => item.name).join(', ')}</p>}
      {candidates.map((group, index) => group.length > 1 && <div key={index} className="mt-2 flex gap-2 overflow-x-auto">
        {group.map(item => <button key={item.id} type="button" aria-pressed={filters.requiredItemIds.includes(item.id)}
          onClick={() => turn.onPick(item.id)} className="flex min-h-11 shrink-0 items-center gap-1 rounded-xl border border-line px-2 text-xs aria-pressed:border-accent aria-pressed:bg-sage">
          <span className="grid size-8 place-items-center overflow-hidden"><ClosetItemVisual item={item} compact /></span>{item.name}
        </button>)}
      </div>)}
      <div className="my-3 flex flex-wrap justify-between gap-1 rounded-xl bg-canvas p-3 text-xs">
        <b>AI 사용권 1개</b><span>보유 {approval.balance}개 → 사용 후 {approval.balance - 1}개</span>
      </div>
      <p className="mb-3 break-keep text-xs leading-4 text-muted">최근 요청 최대 4개와 직전 코디를 AI에 보내요.</p>
      <div className="grid grid-cols-[1fr_2fr] gap-2 text-sm font-bold">
        <button className="min-h-11 rounded-xl border border-line" onClick={() => approval.answer(false)}>취소</button>
        <button className="min-h-11 rounded-xl bg-ink text-surface" onClick={() => approval.answer(true)}>추천받기</button>
      </div>
    </div>
    <button type="button" className="ml-auto block min-h-11 px-2 text-xs font-semibold text-accent" onClick={turn.onEdit}>메시지 수정</button>
  </ConversationReply>
}
