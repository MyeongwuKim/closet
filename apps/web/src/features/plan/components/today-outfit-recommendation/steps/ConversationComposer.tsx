import { ArrowUp } from 'lucide-react'
import { useReducedMotion } from 'motion/react'
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react'

interface ConversationComposerProps {
  onSend: (text: string) => void
  placeholder?: string
  disabled?: boolean
  autoFocus?: boolean
  examples?: string[]
  initialText?: string
  /** 예시를 클릭하면 바로 전송하지 않고 입력창에서 수정할 수 있게 한다. */
  ref?: Ref<{ fill: (text: string) => void; getText: () => string }>
}

/** 첫 요청과 후속 요청에 같은 입력창을 쓴다. 추천 실행과 사용권 확인은 상위 흐름이 맡는다. */
export function ConversationComposer({
  onSend,
  placeholder = '원하는 코디를 적어 주세요',
  disabled = false,
  autoFocus,
  examples,
  initialText = '',
  ref,
}: ConversationComposerProps) {
  const input = useRef<HTMLTextAreaElement>(null)
  const [text, setText] = useState(initialText)
  const [focused, setFocused] = useState(false)
  const reduceMotion = useReducedMotion()
  const showExamples = !focused && !text && !disabled && Boolean(examples?.length)
  const message = text.trim()

  useImperativeHandle(ref, () => ({
    getText: () => input.current?.value.trim() ?? '',
    fill(value) {
      setText(value)
      input.current?.focus()
    },
  }), [])

  useLayoutEffect(() => {
    const field = input.current
    if (!field) return
    field.style.height = 'auto'
    field.style.height = `${field.scrollHeight}px`
  }, [text])

  // 입력 중에는 예시 타이핑을 중지한다. 애니메이션은 입력값이나 전송할 문장을 변경하지 않는다.
  useEffect(() => {
    const field = input.current
    if (!field || !showExamples || !examples?.length || reduceMotion) return
    let index = 0
    let length = examples[0].length
    let timer: number
    const type = () => {
      if (length === examples[index].length) {
        index = (index + 1) % examples.length
        length = 0
      }
      const example = examples[index]
      field.placeholder = example.slice(0, ++length)
      timer = window.setTimeout(type, length === example.length ? 2600 : 80)
    }
    timer = window.setTimeout(type, 2600)
    return () => window.clearTimeout(timer)
  }, [examples, reduceMotion, showExamples])

  function send() {
    if (disabled || !message) return
    onSend(message)
    setText('')
    input.current?.blur()
  }

  return (
    <div className="flex shrink-0 items-center gap-2 rounded-[1.25rem] border border-accent/35 bg-surface py-1.5 pr-2 pl-3.5 shadow-sm focus-within:border-accent">
      <textarea
        ref={input}
        autoFocus={autoFocus}
        aria-label="코디 요청"
        rows={1}
        maxLength={120}
        placeholder={showExamples ? examples?.[0] : placeholder}
        className="min-w-0 flex-1 resize-none bg-transparent text-base leading-6 text-ink outline-none placeholder:text-muted focus:outline-none"
        style={{ maxHeight: '4.5rem' }}
        enterKeyHint="send"
        value={text}
        disabled={disabled}
        onChange={event => setText(event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={event => {
          if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return
          event.preventDefault()
          send()
        }}
      />
      <button type="button" aria-label="보내기" disabled={disabled || !message} onClick={send}
        className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-surface disabled:bg-line disabled:text-muted">
        <ArrowUp size={21} />
      </button>
    </div>
  )
}
