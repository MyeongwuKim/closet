import { clearAccessToken, getAccessToken, hasBrowserSessionChanged, setAccessToken, withSessionLock } from './auth'
import {
  isNativeWebViewRuntime,
  navigateNativeWebView,
  syncNativeAuthSession,
} from '../native-bridge'

interface GraphqlErrorPayload {
  message: string
  extensions?: { code?: string }
}

interface GraphqlResponse<TData> {
  data?: TData
  errors?: GraphqlErrorPayload[]
}

export class GraphqlRequestError extends Error {
  readonly code?: string

  constructor(message: string, code?: string) {
    super(message)
    this.name = 'GraphqlRequestError'
    this.code = code
  }
}

const apiBaseUrl = import.meta.env?.VITE_API_URL ?? 'http://localhost:4000'

type WebSessionSetup = { marker: string; legacyToken?: string }
const viewerQuery = 'query Me { me { id } }'

/** 쿠키 차단 또는 구 API 응답을 로그인 성공으로 오인하지 않도록 별도 요청에서 같은 계정인지 확인한다. */
export async function confirmWebSession(marker: string, userId: string, signal?: AbortSignal) {
  try {
    const data = await graphqlRequest<{ me: { id: string } }>(viewerQuery, undefined, signal, { marker })
    if (data.me.id === userId) return
  } catch (error) {
    if (!(error instanceof GraphqlRequestError) || error.code !== 'UNAUTHENTICATED') throw error
  }
  throw new GraphqlRequestError('로그인 쿠키를 확인할 수 없어요. 쿠키 허용 설정을 확인해주세요.', 'WEB_SESSION_UNAVAILABLE')
}

/** 이전 웹에서 받은 Bearer는 첫 화면을 열기 전에 한 번만 인증하고 저장소에는 세션 식별자만 남긴다. */
export async function migrateWebSession() {
  if (window.ClosetNative || isNativeWebViewRuntime()) return
  const legacyToken = getAccessToken()
  if (!legacyToken || legacyToken.startsWith('web-session:') || legacyToken.startsWith('native-session:')) return
  const exchange = async () => {
    if (getAccessToken() !== legacyToken) return
    const marker = `web-session:${crypto.randomUUID()}`
    const signal = AbortSignal.timeout(10_000)
    const data = await graphqlRequest<{ me: { id: string } }>(viewerQuery, undefined, signal, { marker, legacyToken })
    await confirmWebSession(marker, data.me.id, signal)
    if (getAccessToken() === legacyToken) setAccessToken(marker)
  }
  try {
    await withSessionLock(exchange)
  } catch {
    if (getAccessToken() === legacyToken) clearAccessToken()
  }
}

export async function graphqlRequest<
  TData,
  TVariables extends object = object,
>(query: string, variables?: TVariables, signal?: AbortSignal, transport: 'default' | 'preview-start' | WebSessionSetup = 'default') {
  // The native transport can reach a local HTTP API from our HTTPS WebView.
  const native = window.ClosetNative
  const nativeRequest = (transport === 'preview-start' ? native?.requestPreviewStart : undefined) ?? native?.requestGraphql
  const setup = typeof transport === 'object' ? transport : undefined
  const token = nativeRequest ? null : getAccessToken()
  const marker = setup?.marker ?? (token?.startsWith('web-session:') ? token : undefined)
  if (hasBrowserSessionChanged()) {
    throw new GraphqlRequestError('로그인 계정이 바뀌었어요. 새로고침해주세요.', 'WEB_SESSION_CHANGED')
  }
  // 앱 세션 표시는 웹 요청에 사용할 수 있는 인증 정보가 아니다.
  if (!nativeRequest && token?.startsWith('native-session:')) {
    throw new GraphqlRequestError('앱 연결을 확인해주세요.', 'NATIVE_BRIDGE_UNAVAILABLE')
  }
  const response = nativeRequest
    ? await nativeRequest(query, variables, signal)
    : await fetch(`${apiBaseUrl}/graphql`, {
        method: 'POST',
        redirect: 'error',
        cache: 'no-store',
        credentials: marker ? 'include' : 'omit',
        headers: {
          'content-type': 'application/json',
          ...(marker ? { 'x-closet-web-session': marker } : {}),
          ...(setup?.legacyToken ? { authorization: `Bearer ${setup.legacyToken}` } : {}),
        },
        body: JSON.stringify({ query, variables }),
        signal,
      }).then(async (result) => ({
        ok: result.ok,
        payload: await result.json().catch(() => ({})),
      }))
  const payload = response.payload as GraphqlResponse<TData>

  if (!response.ok || !payload.data) {
    const error = payload.errors?.[0]
    if (!setup && error?.extensions?.code === 'UNAUTHENTICATED' && (nativeRequest || getAccessToken() === token)) {
      clearAccessToken()
      void syncNativeAuthSession(null)
      if (
        !navigateNativeWebView('/login') &&
        window.location.pathname !== '/login'
      ) {
        window.location.assign('/login')
      }
    }
    throw new GraphqlRequestError(
      error?.message ?? '서버 요청을 완료하지 못했어요.',
      error?.extensions?.code,
    )
  }

  return payload.data
}
