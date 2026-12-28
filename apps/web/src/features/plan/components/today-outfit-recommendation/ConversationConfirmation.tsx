import type { ReactNode } from 'react'
import type { Approval } from '../../hooks/useConversationApproval'
import type { WardrobeItem, WeatherSnapshot } from '@closet/types'
import { seasonLabels } from '../../../../constants/seasons'
import { ClosetItemVisual } from '../../../closet/components/ClosetItemVisual'
import type { OutfitRequest, OutfitSelection } from '../../utils/conversationOutfit'
import { ConversationComposer } from './steps/ConversationComposer'

export interface ConversationTurn {
  tomorrow: boolean
  forecast: WeatherSnapshot | null
  message: string
  request: OutfitRequest
  selection?: OutfitSelection
  previous?: OutfitSelection
  note?: string
  onSend: (message: string, selection?: OutfitSelection) => void
  onEdit: () => void
  onPick: (id: string) => void
  onUnpin: (selection: OutfitSelection) => void
}

export function RequestBubble({ message }: { message: string }) {
  return <p className="ml-auto w-fit max-w-[95%] rounded-2xl rounded-br bg-brand-secondary-soft px-3.5 py-2 text-sm font-semibold break-keep text-brand-secondary-ink wrap-anywhere">{message}</p>
}

export function OutfitPalette({ items }: { items: WardrobeItem[] }) {
  const colors = items.filter(item => item.colorMode !== 'patterned' && item.colorMode !== 'multicolor' && /^#[0-9a-f]{6}$/i.test(item.colorHex))
  return <span className="inline-flex shrink-0 -space-x-1.5">
    {colors.map(item => <span key={item.id} role="img" aria-label={item.colorName}
      className="size-5 rounded-full border border-surface shadow-sm" style={{ backgroundColor: item.colorHex }} />)}
  </span>
}

/** 응답을 기다리는 동안에도 요청과 입력창은 확인 카드와 같은 자리에 둔다. */
export function ConversationReply({ message, status, children, onSend }: {
  message: string
  status?: string
  children?: ReactNode
  onSend?: (text: string) => void
}) {
  return <section className="flex h-full flex-col gap-2 pb-[env(safe-area-inset-bottom)]">
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1">
      <RequestBubble message={message} />
      <div className="my-3 flex items-center gap-2 text-xs font-semibold">
        <span className="grid size-8 place-items-center rounded-full bg-ink font-serif text-lg text-surface" aria-hidden>w.</span> 웨어룸
      </div>
      {status && <p role="status" className="flex w-fit items-center gap-2 rounded-2xl rounded-tl bg-canvas px-3 py-2.5 text-sm">
        {status}
        <span aria-hidden className="flex gap-1 text-accent">
          {[0, 1, 2].map(dot => <span key={dot} className="ai-outfit-loading-dot size-1 rounded-full bg-current" />)}
        </span>
      </p>}
      {children}
    </div>
    <ConversationComposer disabled={!onSend} onSend={text => onSend?.(text)} placeholder={status ? '코디 요청' : '요청을 다시 적어 주세요'} />
  </section>
}

/** 전송한 문장과 실제 적용할 조건을 함께 보여 준다. 같은 조건의 다른 옷은 선택 사항이다. */
export function ConversationConfirmation({ turn, approval, items }: { turn: ConversationTurn; approval: Approval; items: WardrobeItem[] }) {
  const { labels, season, candidates, filters } = turn.request
  const selected = filters.requiredItemIds.flatMap(id => items.find(item => item.id === id) ?? [])
  return <ConversationReply message={turn.message} onSend={text => turn.onSend(text)}>
      <p className="mb-3 w-fit rounded-2xl rounded-tl bg-canvas px-3 py-2.5 text-sm">이 조건으로 옷장에서 찾아볼까요?</p>
      <div className="rounded-2xl border border-line p-3.5 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h3 className="break-keep font-semibold wrap-anywhere">{[turn.tomorrow ? '내일' : '오늘', ...labels, seasonLabels[season]].join(' · ')}</h3>
          <OutfitPalette items={selected} />
        </div>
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
        <div className="grid grid-cols-[1fr_2fr] gap-2 text-sm font-bold">
          <button className="min-h-11 rounded-xl border border-line" onClick={() => approval.answer(false)}>취소</button>
          <button className="min-h-11 rounded-xl bg-ink text-surface" onClick={() => approval.answer(true)}>추천받기</button>
        </div>
      </div>
      <button type="button" className="ml-auto block min-h-11 px-2 text-xs font-semibold text-accent" onClick={turn.onEdit}>메시지 수정</button>
  </ConversationReply>
}
