const WEB_ORIGIN = 'https://closet.native'
const WEB_ACCESS_TOKEN_KEY = 'closet-test-access-token'
const EXTERNAL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:'])

function parseUrl(value: unknown) {
  if (typeof value !== 'string' || !value || value.trim() !== value || /[\u0000-\u001f\u007f]/.test(value)) return null
  try {
    const url = new URL(value)
    return url.username || url.password ? null : url
  } catch {
    return null
  }
}

/** 설치 번들과 내장 번들 모두 같은 HTTPS 기준 주소에서만 준비 신호와 기기 요청을 보낸다. */
export function isTrustedWebViewOrigin(value: unknown) {
  const url = parseUrl(value)
  return url?.protocol === 'https:' && url.origin === WEB_ORIGIN
}

/** 내부 문서와 외부 앱으로 전달할 주소를 구분하고 지원하지 않는 이동은 거절한다. */
export function getExternalUrl(value: unknown) {
  const url = parseUrl(value)
  if (!url || !EXTERNAL_PROTOCOLS.has(url.protocol) || url.hostname === 'closet.native') return null
  return url.href
}

/** 비동기 응답이 도착하기 전에 문서가 바뀌어도 외부 화면에는 데이터를 전달하지 않는다. */
export function trustedWebViewScript(script: string) {
  return `
    if (window === window.top && window.location.protocol === 'https:' &&
        window.location.origin === ${JSON.stringify(WEB_ORIGIN)}) {
      ${script}
    }
    true;
  `
}

/** 구버전 웹의 로그인 키는 유지하되 실제 인증 토큰 대신 로그인 상태를 구분하는 임의 값만 기록한다. */
export function createWebViewSessionScript(loadKey: string, sessionId: string, bridgeScript: string) {
  return trustedWebViewScript(`
    window.__closetBundleLoadKey = ${JSON.stringify(loadKey)};
    try {
      window.localStorage.setItem(${JSON.stringify(WEB_ACCESS_TOKEN_KEY)}, ${JSON.stringify('native-session:' + sessionId)});
    } catch (error) {}
    ${bridgeScript}
  `)
}
