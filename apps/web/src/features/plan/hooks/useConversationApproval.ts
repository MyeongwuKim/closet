import { useCallback, useState } from 'react'

export interface Approval {
  balance: number
  answer: (accept: boolean) => void
}

/** 실제 추천 쿼리의 사용권 확인을 대화 안에서 기다린다. 다른 조건을 고르거나 창을 닫으면 이전 확인은 폐기한다. */
export function useConversationApproval() {
  const [approval, setApproval] = useState<Approval | null>(null)
  const [accepted, setAccepted] = useState(false)
  const confirm = useCallback((balance: number, signal: AbortSignal) => new Promise<boolean>(resolve => {
    setAccepted(false)
    const cancel = () => answer(false)
    function answer(accept: boolean) {
      signal.removeEventListener('abort', cancel)
      setApproval(current => current?.answer === answer ? null : current)
      setAccepted(accept && !signal.aborted)
      resolve(accept && !signal.aborted)
    }
    if (signal.aborted) return cancel()
    signal.addEventListener('abort', cancel, { once: true })
    setApproval({ balance, answer })
  }), [])
  return { approval, confirm, accepted }
}
