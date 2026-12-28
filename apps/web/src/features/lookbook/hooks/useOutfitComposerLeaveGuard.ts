import { useEffect } from 'react'
import { useBlocker } from 'react-router-dom'

/** 새 코디는 선택·미리보기 URL 갱신을 허용한다. 저장 코디 수정은 같은 경로에서 다른 상세로 이동할 때도 확인한다. */
export function useOutfitComposerLeaveGuard(hasDraft: boolean, options: { existingOutfitPath?: string; editingSavedOutfit?: boolean }) {
  const blocker = useBlocker(({ currentLocation, nextLocation, historyAction }) =>
    hasDraft && nextLocation.pathname !== '/login'
    && (currentLocation.pathname !== nextLocation.pathname || (options.editingSavedOutfit === true && currentLocation.search !== nextLocation.search))
    && !(historyAction === 'REPLACE' && (
      nextLocation.state?.composerSaved || nextLocation.pathname + nextLocation.search === options.existingOutfitPath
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
