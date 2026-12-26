import { useEffect, useState } from 'react'
import { createPath, Navigate, Outlet, useLocation } from 'react-router-dom'
import { hasBrowserSessionChanged, isLoggedIn } from '../../../lib/auth'
import { isNativeWebViewRuntime } from '../../../native-bridge'

export function RequireAuth() {
  const location = useLocation()
  const [sessionChanged, setSessionChanged] = useState(false)

  // 다른 탭이 계정을 바꾸면 편집 화면과 이탈 확인을 먼저 해제하고 문서 전체의 캐시를 폐기한다.
  useEffect(() => {
    if (isNativeWebViewRuntime()) return
    const checkSession = () => {
      if (hasBrowserSessionChanged()) setSessionChanged(true)
    }
    window.addEventListener('storage', checkSession)
    window.addEventListener('pageshow', checkSession)
    checkSession()
    return () => {
      window.removeEventListener('storage', checkSession)
      window.removeEventListener('pageshow', checkSession)
    }
  }, [])

  useEffect(() => {
    if (sessionChanged) window.location.replace(isLoggedIn() ? '/plan' : '/login')
  }, [sessionChanged])

  if (sessionChanged) return null

  if (!isLoggedIn()) {
    return <Navigate to="/login" replace state={{ from: createPath(location) }} />
  }

  return <Outlet />
}
