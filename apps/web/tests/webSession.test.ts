import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { hasBrowserSessionChanged, isLoggedIn, rememberBrowserSession, setAccessToken, withSessionLock } from '../src/lib/auth'
import { confirmWebSession, graphqlRequest, migrateWebSession } from '../src/lib/graphql'

function browser(t: TestContext, token: string | null) {
  const originalWindow = globalThis.window
  const originalFetch = globalThis.fetch
  const state = { token, requests: [] as RequestInit[] }
  let previous = Promise.resolve()
  const locks = {
    request(name: string, action: () => Promise<void>) {
      assert.equal(name, 'closet-session')
      const next = previous.then(action)
      previous = next.catch(() => undefined)
      return next
    },
  }
  const localStorage = {
    getItem: () => state.token,
    setItem: (_key: string, value: string) => { state.token = value },
    removeItem: () => { state.token = null },
  }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage, navigator: { locks } } })
  t.after(() => {
    globalThis.fetch = originalFetch
    Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow })
  })
  globalThis.fetch = async (_url, options) => {
    state.requests.push(options!)
    return Response.json({ data: { me: { id: 'viewer' } } })
  }
  rememberBrowserSession()
  return state
}

test('여러 탭이 동시에 시작해도 기존 토큰은 한 번만 보내고 쿠키 인증 후 식별자로 교체한다', async t => {
  const state = browser(t, 'legacy')
  await Promise.all([migrateWebSession(), migrateWebSession()])
  assert.match(state.token!, /^web-session:[a-f0-9-]{36}$/)
  assert.equal(hasBrowserSessionChanged(), false)
  assert.equal(state.requests.length, 2)
  for (const [index, options] of state.requests.entries()) {
    assert.equal(options.credentials, 'include')
    const headers = new Headers(options.headers)
    assert.equal(headers.get('x-closet-web-session'), state.token)
    assert.equal(headers.get('authorization'), index === 0 ? 'Bearer legacy' : null)
  }
  await migrateWebSession()
  assert.equal(state.requests.length, 2)
})

test('쿠키 차단·다른 사용자 응답을 로그인 성공으로 처리하거나 이전 토큰으로 재시도하지 않는다', async t => {
  const state = browser(t, 'legacy')
  await assert.rejects(confirmWebSession('web-session:one', 'different'), { code: 'WEB_SESSION_UNAVAILABLE' })
  globalThis.fetch = async () => Response.json({
    errors: [{ message: '로그인이 필요해요.', extensions: { code: 'UNAUTHENTICATED' } }],
  })
  await assert.rejects(confirmWebSession('web-session:one', 'viewer'), { code: 'WEB_SESSION_UNAVAILABLE' })
  await migrateWebSession()
  assert.equal(state.token, null)
})

test('다른 탭에서 로그인하면 이전 화면의 요청을 서버에 보내지 않는다', async t => {
  const state = browser(t, 'web-session:before')
  state.token = 'web-session:after'
  assert.equal(hasBrowserSessionChanged(), true)
  await assert.rejects(graphqlRequest('mutation Logout { logout }'), { code: 'WEB_SESSION_CHANGED' })
  assert.equal(state.requests.length, 0)
  assert.equal(state.token, 'web-session:after')
})

test('쿠키를 지우는 요청이 끝난 뒤에만 다음 로그인 요청을 시작한다', async t => {
  browser(t, 'web-session:before')
  const events: string[] = []
  await Promise.all([
    withSessionLock(async () => {
      events.push('logout')
      await Promise.resolve()
      events.push('cleared')
    }),
    withSessionLock(async () => { events.push('login') }),
  ])
  assert.deepEqual(events, ['logout', 'cleared', 'login'])
})

test('브리지가 없는 앱 식별자는 쿠키 이관과 HTTP 전송에서 모두 제외한다', async t => {
  const state = browser(t, 'native-session:device')
  await migrateWebSession()
  await assert.rejects(graphqlRequest('query Me { me { id } }'), { code: 'NATIVE_BRIDGE_UNAVAILABLE' })
  assert.equal(state.requests.length, 0)
  assert.equal(state.token, 'native-session:device')
})

test('사이트 데이터 저장을 차단한 브라우저에서도 시작 시 로그인 화면을 열 수 있다', async t => {
  const state = browser(t, null)
  Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError') } })
  await migrateWebSession()
  rememberBrowserSession()
  assert.equal(isLoggedIn(), false)
  assert.throws(() => setAccessToken('web-session:one'), /사이트 데이터/)
  assert.equal(state.requests.length, 0)
})
