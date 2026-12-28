import type { TodayOutfitRecommendation, WardrobeItem } from '@closet/types'
import { ChevronRight } from 'lucide-react'
import { ClosetItemVisual } from '../../../closet/components/ClosetItemVisual'
import { formatRecommendationHeadline } from '../../utils/todayOutfitRecommendation'
import { OutfitPalette, type ConversationTurn } from './ConversationConfirmation'
import { ConversationThread } from './ConversationThread'
import { ConversationComposer } from './steps/ConversationComposer'

interface ResultProps {
  turn: ConversationTurn
  selection: TodayOutfitRecommendation
  choices: TodayOutfitRecommendation[]
  disabled: boolean
  onChoice: (index: number) => void
  onDetails: () => void
  onEdit: (item?: WardrobeItem) => void
}

/** 받은 후보 전환과 새 요청을 구분한다. 아래 입력창과 저장 버튼은 본문 스크롤에 가리지 않는다. */
export function ConversationResult({ turn, selection, choices, disabled, onChoice, onDetails, onEdit }: ResultProps) {
  const scope = turn.selection ? undefined : choices[0]?.conversationScope
  const request = turn.request
  const previous = scope === 'new' || request.startsContext ? undefined : turn.previous
  const active = { request, choices, index: choices.findIndex(choice => choice.items === selection.items) }
  const send = (text: string) => turn.onSend(text, active)
  const before = previous?.choices[previous.index].items ?? []
  const added = selection.items.filter(item => !before.some(prev => prev.id === item.id))
  const removed = before.filter(item => !selection.items.some(next => next.id === item.id))
  const hasBottom = selection.items.some(item => item.category === 'bottom')
  const hasOuter = selection.items.some(item => item.category === 'outer')
  const actionClass = 'min-h-10 rounded-full border border-line px-2 text-xs font-semibold text-accent'
  return <>
    <ConversationThread leadIn={turn.leadIn} message={turn.message} turnId={turn.turnId} history={turn.history}>
      <div className="flex items-center justify-between text-xs">
        <span className="font-bold">{scope === 'new' ? '새 코디' : scope === 'continue' ? '이어서 추천한 코디' : '추천 코디'} {choices.length}개</span>
        <OutfitPalette items={selection.items} />
      </div>
      {choices.length > 1 && <div role="group" aria-label="추천 코디 선택" className="flex gap-1.5">
        {choices.map((choice, index) => <button key={index} type="button" disabled={disabled || request.pinned.some(id => !choice.items.some(item => item.id === id))} aria-pressed={index === active.index}
          onClick={() => onChoice(index)} className="min-h-11 flex-1 rounded-xl bg-canvas text-sm font-bold aria-pressed:bg-ink aria-pressed:text-white">
          코디 {index + 1}
        </button>)}
      </div>}
      {turn.note && <p role="status" className="rounded-xl bg-sage px-3 py-2 text-xs font-medium text-accent">{turn.note}</p>}
      {added.length === 1 && removed.length === 1 && <p className="text-xs text-muted">{removed[0].name} → {added[0].name}</p>}
      {choices[0]?.source === 'fallback' && <p className="text-xs leading-5 text-muted">AI 응답을 받지 못해 기본 조합을 보여드려요. 사용권은 차감되지 않았어요.</p>}
      <p aria-live="polite" className="w-fit rounded-2xl rounded-tl bg-canvas px-3 py-2 text-sm leading-5 break-keep wrap-anywhere">{selection.summary}</p>
      <div className="outfit-chat-card rounded-2xl border border-line p-2">
        <div className="flex gap-1.5" role="group" aria-label="옷별 교체">
          {selection.items.map(item => <button type="button" key={item.id} disabled={disabled}
            aria-label={item.name + ' 바꾸기'} aria-haspopup="dialog" onClick={() => onEdit(item)}
            className="min-w-0 flex-1 text-left">
            <span className="flex h-[clamp(4rem,9dvh,5rem)] items-center justify-center overflow-hidden rounded-xl bg-canvas p-1 [&_img]:max-h-full [&_img]:object-contain">
              <ClosetItemVisual item={item} />
            </span>
            <span className="mt-1 block truncate text-xs font-medium">{item.name}</span>
          </button>)}
        </div>
        <h2 className="mt-1 break-keep text-[15px] font-bold wrap-anywhere">{formatRecommendationHeadline(selection.headline)}</h2>
        <div className="mt-1 flex items-center justify-between border-t border-line text-xs font-bold text-accent">
          <button type="button" onClick={onDetails} className="flex min-h-11 items-center gap-1" aria-label="설명 전체 보기">조합 이유 더 보기 <ChevronRight size={14} /></button>
          <button type="button" className="min-h-11" aria-label="추천 코디 구성 변경하기" onClick={() => onEdit()}>코디 편집</button>
        </div>
      </div>
      <div className="flex gap-1.5 overflow-x-auto whitespace-nowrap [&>button]:shrink-0">
        {request.pinned.length > 0 && <button className={actionClass} onClick={() => turn.onUnpin(active)}>고정 풀기</button>}
        {previous && <button className={actionClass} onClick={() => send('이전 코디로 복원')}>이전 코디</button>}
        {hasBottom && <button className={actionClass} onClick={() => send('바지만 바꿔 줘')}>바지만 바꿔 줘</button>}
        {hasOuter && <button className={actionClass} onClick={() => send('다른 겉옷으로 추천해 줘')}>다른 겉옷으로</button>}
        <button className={actionClass} onClick={() => send('좀 더 밝게')}>더 밝게</button>
      </div>
    </ConversationThread>
    <div className="order-last shrink-0 pt-1">
      <ConversationComposer onSend={send} disabled={disabled} placeholder="바꾸고 싶은 부분을 알려주세요" />
    </div>
  </>
}
