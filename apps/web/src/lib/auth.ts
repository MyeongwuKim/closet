const ACCESS_TOKEN_KEY = 'closet-test-access-token'
let browserSession: string | null | undefined

function sessionStorageArea() {
  try {
    return window.localStorage
  } catch {
    // 쿠키와 사이트 데이터를 모두 차단한 브라우저에서도 로그인 화면은 열 수 있어야 한다.
    return null
  }
}

// 기존 키는 계정 변경 감지에 사용한다. 신규 로그인은 웹·앱 모두 인증에 쓸 수 없는 식별자만 기록한다.
export function getAccessToken() {
  return sessionStorageArea()?.getItem(ACCESS_TOKEN_KEY) ?? null
}

export function setAccessToken(accessToken: string) {
  const storage = sessionStorageArea()
  if (!storage) throw new Error('로그인하려면 쿠키와 사이트 데이터 저장을 허용해주세요.')
  storage.setItem(ACCESS_TOKEN_KEY, accessToken)
  browserSession = accessToken
}

export function clearAccessToken() {
  sessionStorageArea()?.removeItem(ACCESS_TOKEN_KEY)
  browserSession = null
}

/** 이전 화면의 폼과 캐시가 다른 탭에서 새로 로그인한 계정으로 전송되지 않게 한다. */
export function rememberBrowserSession() {
  if (!window.ClosetNative && !window.ClosetRuntimeConfig?.isNativeWebView) browserSession = getAccessToken()
}

export function hasBrowserSessionChanged() {
  return !window.ClosetNative && !window.ClosetRuntimeConfig?.isNativeWebView &&
    browserSession !== undefined && browserSession !== getAccessToken()
}

/** 동시에 열린 탭의 쿠키 발급과 만료 응답이 서로 덮어쓰지 않도록 순서를 맞춘다. */
export function withSessionLock<T>(action: () => Promise<T>): Promise<T> {
  if (window.ClosetNative || window.ClosetRuntimeConfig?.isNativeWebView || !window.navigator?.locks) return action()
  return window.navigator.locks.request('closet-session', action)
}

export function isLoggedIn() {
  return Boolean(getAccessToken())
}
