import { useEffect } from 'react'
import { useBlocker } from 'react-router-dom'

/** 입력만 한 변경을 버리는 일반 화면 이동·브라우저 닫기를 확인한다. 세션 종료와 이미 제출한 저장 요청은 가로막지 않는다. */
export function useStyleProfileLeaveGuard(hasChanges: boolean, isSaving: boolean) {
  const shouldConfirm = hasChanges && !isSaving
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    shouldConfirm && nextLocation.pathname !== '/login' && (
      currentLocation.pathname !== nextLocation.pathname ||
      currentLocation.search !== nextLocation.search ||
      currentLocation.hash !== nextLocation.hash
    ),
  )

  useEffect(() => {
    if (!shouldConfirm) return
    const confirmUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', confirmUnload)
    return () => window.removeEventListener('beforeunload', confirmUnload)
  }, [shouldConfirm])

  return blocker
}
