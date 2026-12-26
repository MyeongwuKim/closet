import { useEffect } from 'react'
import { useBlocker } from 'react-router-dom'

/** 옷이 남은 편집 화면을 벗어날 때만 확인한다. 선택·미리보기 URL 갱신과 저장된 코디 열기는 그대로 진행한다. */
export function useOutfitComposerLeaveGuard(hasDraft: boolean, existingOutfitPath?: string) {
  const blocker = useBlocker(({ currentLocation, nextLocation, historyAction }) =>
    hasDraft && nextLocation.pathname !== '/login'
    && currentLocation.pathname !== nextLocation.pathname
    && !(historyAction === 'REPLACE' && (
      nextLocation.state?.composerSaved || nextLocation.pathname + nextLocation.search === existingOutfitPath
    )),
  )

  useEffect(() => {
    if (!hasDraft) return
    const confirmUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', confirmUnload)
    return () => window.removeEventListener('beforeunload', confirmUnload)
  }, [hasDraft])

  return blocker
}
