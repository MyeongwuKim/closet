import assert from 'node:assert/strict'
import { scryptSync } from 'node:crypto'
import test, { type TestContext } from 'node:test'
import { buildApp } from '../../app.js'
import { pushDeviceRepository } from '../push/push.repository.js'
import type { ViewerRecord } from '../user/user.repository.js'
import { authRepository } from './auth.repository.js'
import { hashSessionToken } from './sessionToken.js'

const loginId = 'auth-test-user'
const password = 'fixture-password'
const viewerId = 'viewer'
const loginMutation = `mutation Login($input: TestLoginInput!) {
  testLogin(input: $input) { accessToken viewer { id } }
}`
const viewerQuery = 'query { me { id } }'

type GraphqlResponse<T> = {
  data?: T | null
  errors?: { extensions: { code: string } }[]
}

function assertGraphqlError(result: GraphqlResponse<unknown>, code: string) {
  assert.equal(result.data, null)
  assert.deepEqual(result.errors?.map((error) => error.extensions.code), [code])
}

/** 로그인과 세션 처리에는 실제 GraphQL·인증 로직을 사용하고 계정과 세션은 메모리에 보관한다. */
async function createAuthFixture(t: TestContext, existingPassword = password) {
  const now = new Date()
  const viewer: ViewerRecord = {
    id: viewerId,
    displayName: '인증 테스트 사용자',
    email: null,
    isTemporary: true,
    lastLoginAt: null,
    wearWeatherLatitude: null,
    wearWeatherLongitude: null,
    createdAt: now,
    updatedAt: now,
    styleProfile: null,
    settings: null,
    preferredStyles: [],
  }
  const passwordSalt = 'fixture-salt'
  const account = {
    id: 'test-account',
    userId: viewer.id,
    user: viewer,
    loginId,
    passwordSalt,
    passwordHash: scryptSync(existingPassword, passwordSalt, 64).toString('hex'),
    createdAt: now,
    updatedAt: now,
  }
  type Session = NonNullable<Awaited<ReturnType<typeof authRepository.findSession>>>
  const sessions = new Map<string, Session>()
  t.mock.method(authRepository, 'findTestAccount', async (id: string) => id === loginId ? account : null)
  const createUser = t.mock.method(authRepository, 'createTestUser', async () => viewer)
  const updateLastLogin = t.mock.method(authRepository, 'updateLastLogin', async () => viewer)
  const createSession = t.mock.method(authRepository, 'createSession', async (userId: string, tokenHash: string, expiresAt: Date) => {
    const session = { id: `session-${sessions.size + 1}`, userId, tokenHash, expiresAt, createdAt: now, lastUsedAt: now, user: viewer }
    sessions.set(tokenHash, session)
    return session
  })
  t.mock.method(authRepository, 'findSession', async (tokenHash: string) => sessions.get(tokenHash) ?? null)
  const touchSession = t.mock.method(authRepository, 'touchSession', async () => undefined)
  t.mock.method(authRepository, 'deleteSession', async (tokenHash: string) => ({ count: Number(sessions.delete(tokenHash)) }))
  const deletePushDevices = t.mock.method(pushDeviceRepository, 'deleteForSession', async () => ({ count: 1 }))

  const app = await buildApp()
  t.after(() => app.close())

  async function request<T>(query: string, accessToken?: string, variables?: Record<string, unknown>) {
    const response = await app.inject({
      method: 'POST',
      url: '/graphql',
      headers: accessToken ? { authorization: `Bearer ${accessToken}` } : undefined,
      payload: { query, variables },
    })
    assert.equal(response.statusCode, 200)
    return response.json<GraphqlResponse<T>>()
  }

  const login = (attempt: string) => request<{ testLogin: { accessToken: string; viewer: { id: string } } }>(
    loginMutation,
    undefined,
    { input: { loginId, password: attempt } },
  )

  async function signIn() {
    const result = await login(password)
    assert.equal(result.errors, undefined)
    assert.equal(result.data?.testLogin.viewer.id, viewer.id)
    const accessToken = result.data?.testLogin.accessToken
    assert.ok(accessToken)
    return accessToken
  }

  async function assertSignedIn(accessToken: string) {
    const result = await request<{ me: { id: string } }>(viewerQuery, accessToken)
    assert.equal(result.errors, undefined)
    assert.deepEqual(result.data, { me: { id: viewer.id } })
  }

  return { app, request, login, createUser, signIn, assertSignedIn, sessions, updateLastLogin, createSession, touchSession, deletePushDevices }
}

test('잘못된 비밀번호를 거절하고 기존 계정의 로그인 시각과 세션을 변경하지 않는다', async (t) => {
  const fixture = await createAuthFixture(t)
  const accessToken = await fixture.signIn()

  assertGraphqlError(await fixture.login('wrong-password'), 'INVALID_TEST_CREDENTIALS')
  assert.equal(fixture.updateLastLogin.mock.callCount(), 1)
  assert.equal(fixture.createSession.mock.callCount(), 1)
  await fixture.assertSignedIn(accessToken)
})

test('만료된 세션으로 인증을 거절하고 마지막 사용을 갱신하지 않으며 세션을 제거한다', async (t) => {
  const fixture = await createAuthFixture(t)
  const accessToken = await fixture.signIn()
  await fixture.assertSignedIn(accessToken)
  const tokenHash = hashSessionToken(accessToken)
  const session = fixture.sessions.get(tokenHash)
  assert.ok(session)
  session.expiresAt = new Date(0)

  assertGraphqlError(await fixture.request(viewerQuery, accessToken), 'UNAUTHENTICATED')
  assert.equal(fixture.touchSession.mock.callCount(), 1)
  assert.equal(fixture.sessions.has(tokenHash), false)
})

test('로그아웃한 토큰을 다시 사용할 수 없고 다른 세션은 유지된다', async (t) => {
  const fixture = await createAuthFixture(t)
  const accessToken = await fixture.signIn()
  const otherToken = await fixture.signIn()
  await fixture.assertSignedIn(accessToken)

  const result = await fixture.request<{ logout: boolean }>('mutation { logout }', accessToken)
  assert.equal(result.errors, undefined)
  assert.deepEqual(result.data, { logout: true })
  assert.deepEqual(fixture.deletePushDevices.mock.calls.map((call) => call.arguments), [[hashSessionToken(accessToken)]])
  assertGraphqlError(await fixture.request(viewerQuery, accessToken), 'UNAUTHENTICATED')
  await fixture.assertSignedIn(otherToken)
})

function setSignup(t: TestContext, enabled: boolean) {
  const previous = process.env.ALLOW_TEST_ACCOUNT_SIGNUP
  process.env.ALLOW_TEST_ACCOUNT_SIGNUP = String(enabled)
  t.after(() => {
    if (previous === undefined) delete process.env.ALLOW_TEST_ACCOUNT_SIGNUP
    else process.env.ALLOW_TEST_ACCOUNT_SIGNUP = previous
  })
}

test('자동 가입 미설정 시 운영은 신규 ID를 거절하고 지정된 개발 서비스만 허용한다', async (t) => {
  const original = process.env
  process.env = { ...original, NODE_ENV: 'production' }
  t.after(() => { process.env = original })
  delete process.env.ALLOW_TEST_ACCOUNT_SIGNUP
  delete process.env.K_SERVICE
  const fixture = await createAuthFixture(t)
  const register = () => fixture.request(loginMutation, undefined, {
    input: { loginId: 'new-viewer', password },
  })
  assertGraphqlError(await register(), 'INVALID_TEST_CREDENTIALS')
  process.env.K_SERVICE = 'wearroom-api-prod'
  assertGraphqlError(await register(), 'INVALID_TEST_CREDENTIALS')
  assert.equal(fixture.createUser.mock.callCount(), 0)
  await fixture.signIn()
  process.env.K_SERVICE = 'wearroom-api-dev'
  assert.equal((await register()).errors, undefined)
  assert.equal(fixture.createUser.mock.callCount(), 1)
})

test('신규 가입은 앞뒤 공백을 제외한 12자부터 허용한다', async (t) => {
  setSignup(t, true)
  const fixture = await createAuthFixture(t)
  const register = (value: string) => fixture.request(loginMutation, undefined, {
    input: { loginId: 'new-viewer', password: value },
  })
  assertGraphqlError(await register(' 12345678901 '), 'INVALID_TEST_LOGIN')
  assert.equal(fixture.createUser.mock.callCount(), 0)
  assert.equal((await register('123456789012')).errors, undefined)
  assert.equal(fixture.createUser.mock.callCount(), 1)
})

test('자동 가입이 닫혀 있어도 기존 계정은 4자 비밀번호로 로그인할 수 있다', async (t) => {
  setSignup(t, false)
  const fixture = await createAuthFixture(t, '1234')
  assertGraphqlError(await fixture.request(loginMutation, undefined, {
    input: { loginId: 'new-viewer', password },
  }), 'INVALID_TEST_CREDENTIALS')
  assert.equal(fixture.createUser.mock.callCount(), 0)
  assert.equal((await fixture.login('1234')).errors, undefined)
})

test('웹 로그인과 로그아웃은 허용한 출처의 세션 식별자와 HttpOnly 쿠키를 함께 확인한다', async t => {
  const original = process.env
  process.env = { ...original, WEB_ORIGIN: 'https://web.example' }
  t.after(() => { process.env = original })
  const { app, sessions } = await createAuthFixture(t)
  const headers = {
    origin: 'https://web.example',
    'x-closet-web-session': 'web-session:325ed642-f629-4e55-b7d2-26509d09cdca',
  }
  const login = await app.inject({
    method: 'POST', url: '/graphql', headers,
    payload: { query: loginMutation, variables: { input: { loginId, password } } },
  })
  assert.equal(login.statusCode, 200)
  assert.equal(login.headers['access-control-allow-credentials'], 'true')
  assert.equal(login.headers['access-control-allow-origin'], headers.origin)
  assert.deepEqual(login.json().data.testLogin, { accessToken: '', viewer: { id: viewerId } })
  const issued = String(login.headers['set-cookie'])
  assert.match(issued, /^__Host-closet-session=/)
  for (const attr of ['HttpOnly', 'Path=/', 'Secure', 'SameSite=None', 'Partitioned']) {
    assert.ok(issued.split('; ').includes(attr))
  }
  const cookie = issued.split(';')[0]
  const request = (requestHeaders: Record<string, string>, query = viewerQuery) =>
    app.inject({ method: 'POST', url: '/graphql', headers: requestHeaders, payload: { query } })
  const signed = await request({ ...headers, cookie })
  assert.equal(signed.json().data.me.id, viewerId)
  assertGraphqlError((await request({ cookie })).json(), 'UNAUTHENTICATED')
  assertGraphqlError((await request(headers)).json(), 'UNAUTHENTICATED')
  assertGraphqlError((await request({ ...headers, cookie, 'x-closet-web-session': 'web-session:cacf97b0-ca6d-4373-aadf-00298954c2f4' })).json(), 'UNAUTHENTICATED')
  const logout = 'mutation { logout }'
  for (const origin of ['https://untrusted.example', 'null', '']) {
    const blocked = await request({ ...headers, cookie, origin }, logout)
    assert.equal(blocked.statusCode, 403)
    assert.equal(sessions.size, 1)
  }
  const out = await request({ ...headers, cookie }, logout)
  assert.equal(out.json().data.logout, true)
  assert.match(String(out.headers['set-cookie']), /Max-Age=0/)
  assert.equal(sessions.size, 0)
  assertGraphqlError((await request({ ...headers, cookie })).json(), 'UNAUTHENTICATED')
})

test('기존 브라우저의 유효한 Bearer만 쿠키로 옮기고 서버 세션은 늘리지 않는다', async t => {
  const original = process.env
  process.env = { ...original, WEB_ORIGIN: 'http://localhost:5173' }
  t.after(() => { process.env = original })
  const { app, signIn, sessions } = await createAuthFixture(t)
  const token = await signIn()
  const exchange = (value: string) => app.inject({
    method: 'POST', url: '/graphql',
    headers: {
      origin: 'http://localhost:5173', authorization: 'Bearer ' + value,
      'x-closet-web-session': 'web-session:325ed642-f629-4e55-b7d2-26509d09cdca',
    },
    payload: { query: viewerQuery },
  })
  const invalid = await exchange('invalid')
  assert.equal(invalid.headers['set-cookie'], undefined)
  const valid = await exchange(token)
  assert.equal(valid.json().data.me.id, viewerId)
  assert.match(String(valid.headers['set-cookie']), /HttpOnly; Path=\/graphql; SameSite=Lax/)
  assert.equal(sessions.size, 1)
})
