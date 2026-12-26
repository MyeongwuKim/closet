import assert from 'node:assert/strict'
import test from 'node:test'
import { graphqlRequest } from '../src/lib/graphql'

test('앱 세션 식별자는 브리지가 없어도 HTTP 인증 토큰으로 보내지 않는다', async t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: { getItem: () => 'native-session:fixture' } },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'window', original)
    else Reflect.deleteProperty(globalThis, 'window')
  })
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('HTTP 전송 금지') })
  await assert.rejects(graphqlRequest('{ me { id } }'), { code: 'NATIVE_BRIDGE_UNAVAILABLE' })
  assert.equal(fetch.mock.callCount(), 0)
})
