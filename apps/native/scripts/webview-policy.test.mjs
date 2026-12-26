import assert from 'node:assert/strict'
import test from 'node:test'
import { createContext, runInContext } from 'node:vm'
import { handleNativeAuthSessionRequest } from '../src/webview/bridge/authSessionBridge.ts'
import { createClosetWebViewBridgeScript } from '../src/webview/bridge/injectedScript.ts'
import { postNativeBridgeResponse } from '../src/webview/bridge/responses.ts'
import { createWebViewSessionScript, getExternalUrl, isTrustedWebViewOrigin } from '../src/webview/bridge/webViewPolicy.ts'

function documentContext(url, mainFrame = true) {
  const storage = new Map([['closet-test-access-token', 'legacy-session']])
  const window = {
    location: new URL(url),
    localStorage: { setItem: (key, value) => storage.set(key, value) },
    ReactNativeWebView: { postMessage() {} },
  }
  window.top = mainFrame ? window : {}
  const context = createContext({ window })
  const webViewRef = { current: { injectJavaScript: script => runInContext(script, context) } }
  return { storage, window, webViewRef, context }
}

test('번들 주소와 외부 앱에 전달할 링크를 구분하고 지원하지 않는 주소를 거절한다', () => {
  for (const url of ['https://closet.native', 'https://closet.native/#/plan']) {
    assert.equal(isTrustedWebViewOrigin(url), true)
    assert.equal(getExternalUrl(url), null)
  }
  for (const url of ['https://open-meteo.com/', 'http://example.test/', 'mailto:test@example.test', 'tel:123']) {
    assert.equal(isTrustedWebViewOrigin(url), false)
    assert.equal(getExternalUrl(url), url)
  }
  for (const url of [undefined, '', 'invalid', 'about:blank', 'javascript:', 'data:', 'blob:', 'file:', 'http://closet.native/', 'https://closet.native:8443/', 'https://user@example.test/']) {
    assert.equal(isTrustedWebViewOrigin(url), false)
    assert.equal(getExternalUrl(url), null)
  }
})

test('같은 로그인 상태로 재시도하면 식별자를 유지하고 새 세션에서는 이전 값을 대체한다', () => {
  const { window, storage, context } = documentContext('https://closet.native/#/plan')
  for (const [key, sessionId] of [['a', 'one'], ['b', 'one'], ['c', 'two']]) {
    runInContext(createWebViewSessionScript(key, sessionId, createClosetWebViewBridgeScript(false)), context)
    assert.equal(storage.get('closet-test-access-token'), 'native-session:' + sessionId)
    assert.equal(window.__closetBundleLoadKey, key)
    assert.equal(typeof window.ClosetNative.requestGraphql, 'function')
  }
})

test('외부 문서와 하위 프레임에는 세션·브리지·늦은 응답을 주입하지 않는다', () => {
  for (const [url, main] of [['https://example.test', true], ['https://closet.native/', false], ['about:blank', true]]) {
    const { window, storage, context, webViewRef } = documentContext(url, main)
    runInContext(createWebViewSessionScript('key', 'one', createClosetWebViewBridgeScript(false)), context)
    assert.equal(window.ClosetNative, undefined)
    assert.equal(storage.get('closet-test-access-token'), 'legacy-session')
    window.__CLOSET_NATIVE_BRIDGE_RESPONSE__ = () => assert.fail('응답을 주입하면 안 됩니다.')
    postNativeBridgeResponse(webViewRef, 'id', { ok: true, data: null })
  }
})

test('상태 식별자를 인증값으로 저장하지 않으며 로그아웃에는 정상 응답한다', async () => {
  const { window, webViewRef } = documentContext('https://closet.native/')
  const calls = []
  const responses = []
  window.__CLOSET_NATIVE_BRIDGE_RESPONSE__ = (_, result) => responses.push(result.ok)
  for (const accessToken of ['native-session:one', '', 'sample', null]) {
    await handleNativeAuthSessionRequest({ type: 'closet:native-auth-session', id: 'id', accessToken }, webViewRef, value => calls.push(value))
  }
  assert.deepEqual(calls, ['sample', null])
  assert.deepEqual(responses, [false, false, true, true])
})
