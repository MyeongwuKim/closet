import { ChevronUp } from 'lucide-react'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import type { OutfitSelection } from '../../utils/conversationOutfit'
import './ConversationThread.css'

export interface ThreadProps {
  message: string
  history?: (OutfitSelection | { message: string; reply: string })[]
  leadIn?: string[]
  turnId?: number
  children?: ReactNode
  requestAction?: ReactNode
}

// 같은 팝업에서 대기·확인·결과를 교체할 때 문장 애니메이션을 처음부터 재생하지 않는다.
// 팝업을 닫으면 참조가 해제되며, 메시지 원문은 이곳에 저장하지 않는다.
const entryTimes = new WeakMap<Element, { id: number; start: number }>()

function RequestBubble({ message }: { message: string }) {
  return <p className="ml-auto w-fit rounded-2xl rounded-br bg-brand-secondary-soft px-3.5 py-2 text-sm font-semibold break-keep text-brand-secondary-ink wrap-anywhere">{message}</p>
}

/** 최신 문장을 위에 맞추고, 이전 코디는 같은 스크롤 안에서 거슬러 읽을 수 있게 한다. */
export function ConversationThread({ message, history = [], leadIn = [], turnId = 0, children, requestAction }: ThreadProps) {
  const hasHistory = history.length + leadIn.length > 0
  const body = useRef<HTMLDivElement>(null)
  const earlier = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    const scroll = body.current
    if (!scroll) return
    // 대기, 확인, 결과의 높이가 달라도 같은 요청은 같은 위치에서 읽을 수 있게 한다.
    scroll.scrollTop = earlier.current?.offsetHeight ?? 0
    const dialog = scroll.closest('[role="dialog"]') ?? scroll
    const last = entryTimes.get(dialog)
    const now = performance.now()
    const start = last?.id === turnId ? last.start : now
    entryTimes.set(dialog, { id: turnId, start })
    scroll.style.setProperty('--request-delay', (start - now) + 'ms')
  }, [turnId])

  function showPrevious() {
    const previous = earlier.current?.children[Math.max(0, history.length - 1)]
    if (!(previous instanceof HTMLElement)) return
    body.current?.scrollTo({ top: previous.offsetTop, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }

  return <div ref={body} className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain py-1">
    {hasHistory && <section ref={earlier} aria-label="이전 대화">
      {history.map((entry, i) => {
        const freeReply = 'reply' in entry
        const outfit = freeReply ? null : entry.choices[entry.index]
        return <div key={i} className="space-y-2">
          {!freeReply && entry.request.leadIn?.map((text, index) => <RequestBubble key={index} message={text} />)}
          <RequestBubble message={freeReply ? entry.message : entry.request.message} />
          {outfit && <p className="text-xs leading-4 break-keep text-muted wrap-anywhere">
            <b>{outfit.headline}</b> · {outfit.items.map(item => item.name).join(' · ')}
          </p>}
          <div className="pb-3">
            <p className="w-fit max-w-[94%] rounded-2xl rounded-tl bg-canvas px-3 py-2 text-sm leading-5 break-keep whitespace-pre-line wrap-anywhere">
              {freeReply ? entry.reply : outfit?.stylingPoint || outfit?.summary}
            </p>
          </div>
        </div>
      })}
      {leadIn.map((text, i) => (
        <div key={i} className="pb-1.5">
          <RequestBubble message={text} />
        </div>
      ))}
    </section>}
    <section aria-label="현재 대화" className="min-h-full">
      <div className="flow-root">
        <div className="mb-1 flex items-start gap-2">
          {hasHistory && <button type="button" onClick={showPrevious} className="flex min-h-9 shrink-0 items-center gap-1 text-xs font-semibold text-muted">
            <ChevronUp size={14} aria-hidden />이전 대화
          </button>}
          <div className="outfit-chat-request ml-auto flex min-w-0 max-w-[95%] items-center">
            {requestAction}
            <RequestBubble message={message} />
          </div>
        </div>
        <div className="outfit-chat-answer space-y-1">
          {children}
        </div>
      </div>
    </section>
  </div>
}
