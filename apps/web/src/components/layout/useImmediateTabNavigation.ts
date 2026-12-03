import type { MouseEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

/** 주요 탭은 전환 작업을 기다리지 않고 새 경로와 Suspense fallback을 먼저 커밋한다. */
export function useImmediateTabNavigation() {
  const navigate = useNavigate()
  const location = useLocation()

  return (event: MouseEvent<HTMLAnchorElement>, to: string) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
    if (event.currentTarget.target && event.currentTarget.target !== '_self') return

    event.preventDefault()
    void navigate(to, { flushSync: true, replace: to === location.pathname + location.search + location.hash })
  }
}
