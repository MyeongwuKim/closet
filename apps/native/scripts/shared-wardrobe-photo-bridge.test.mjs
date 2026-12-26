import assert from 'node:assert/strict'
import test from 'node:test'
import { createContext, runInContext } from 'node:vm'
import { createClosetWebViewBridgeScript } from '../src/webview/bridge/injectedScript.ts'
import { isTrustedWebViewOrigin } from '../src/webview/bridge/webViewPolicy.ts'
import { parseNativeBridgeRequest } from '../src/webview/bridge/messageGuards.ts'
import { collectSharedWardrobePhotoThumbnails, getSharedWardrobePhotoMetadata, selectSharedWardrobePhotoFiles } from '../src/webview/bridge/sharedWardrobePhotoTransfer.ts'
import { createSharedWardrobePhotoNavigationScript } from '../src/wardrobeShare/sharedWardrobePhotoNavigation.ts'

function harness(supported = true, inbox = true) {
  const requests = []
  const timers = new Map()
  let sequence = 0
  const window = { ReactNativeWebView: { postMessage(raw) { requests.push(parseNativeBridgeRequest(raw)) } } }
  const context = createContext({
    window, DOMException,
    setTimeout(callback) { timers.set(++sequence, callback); return sequence },
    clearTimeout(id) { timers.delete(id) },
  })
  runInContext(createClosetWebViewBridgeScript(false, false, supported, inbox), context)
  return { window, requests, timers }
}

test('공유 수신 모듈이 없는 이전 앱에는 공유 API를 노출하지 않는다', () => {
  const { window } = harness(false)
  assert.equal(window.ClosetNative.getSharedWardrobePhotos, undefined)
  assert.equal(window.ClosetNative.acknowledgeSharedWardrobePhotos, undefined)
  assert.equal(window.ClosetNative.getSharedWardrobePhotoInbox, undefined)
  assert.equal(window.ClosetNative.getSharedWardrobePhotoThumbnails, undefined)
  const legacy = harness(true, false).window
  assert.equal(typeof legacy.ClosetNative.getSharedWardrobePhotos, 'function')
  assert.equal(legacy.ClosetNative.getSharedWardrobePhotoInbox, undefined)
  assert.equal(legacy.ClosetNative.getSharedWardrobePhotoThumbnails, undefined)
})

test('공유 사진은 부분 응답으로 전송하고 사용자가 확인한 ID를 별도 요청으로 정리한다', async () => {
  const { window, requests, timers } = harness()
  const photos = []
  const promise = window.ClosetNative.getSharedWardrobePhotos((photo) => photos.push(photo))
  const get = requests.at(-1)
  assert.equal(get.type, 'closet:native-get-shared-wardrobe-photos')
  const photo = { shareId: '95c8a39f-6611-41c3-9717-6fa1fdecbf8a', base64: 'YQ==', mimeType: 'image/png', fileName: 'shirt.png' }
  window.__CLOSET_NATIVE_BRIDGE_RESPONSE__(get.id, { ok: true, data: photo, partial: true })
  window.__CLOSET_NATIVE_BRIDGE_RESPONSE__(get.id, { ok: true, data: { status: 'selected', skippedCount: 0 } })
  window.__CLOSET_NATIVE_BRIDGE_RESPONSE__(get.id, { ok: true, data: photo, partial: true })
  assert.deepEqual(photos, [photo])
  assert.deepEqual(await promise, { status: 'selected', skippedCount: 0 })
  const ack = window.ClosetNative.acknowledgeSharedWardrobePhotos(['95c8a39f-6611-41c3-9717-6fa1fdecbf8a'])
  const request = requests.at(-1)
  assert.equal(request.type, 'closet:native-acknowledge-shared-wardrobe-photos')
  assert.deepEqual(request.ids, ['95c8a39f-6611-41c3-9717-6fa1fdecbf8a'])
  window.__CLOSET_NATIVE_BRIDGE_RESPONSE__(request.id, { ok: true, data: null })
  await ack
  assert.equal(timers.size, 0)
})

test('공유 수신을 취소하면 늦은 사진을 무시하고 원본을 정리하지 않는다', async () => {
  const { window, requests, timers } = harness()
  const controller = new AbortController()
  const promise = window.ClosetNative.getSharedWardrobePhotos(() => assert.fail('late photo'), controller.signal)
  controller.abort()
  await assert.rejects(promise, { name: 'AbortError' })
  assert.equal(timers.size, 0)
  window.__CLOSET_NATIVE_BRIDGE_RESPONSE__(requests.at(-1).id, { ok: true, data: {}, partial: true })
  assert.equal(requests.filter((request) => request?.type === 'closet:native-acknowledge-shared-wardrobe-photos').length, 0)
})

test('공유 원본 정리 요청은 파일 경로나 과도한 요청 목록을 거절한다', () => {
  const type = 'closet:native-acknowledge-shared-wardrobe-photos'
  for (const ids of [[], ['../x'], ['/tmp/file'], ['with space'], [1], ['not-a-uuid'], Array(101).fill('95c8a39f-6611-41c3-9717-6fa1fdecbf8a'), 'id']) {
    assert.equal(parseNativeBridgeRequest(JSON.stringify({ type, id: 'request', ids })), null)
  }
  assert.equal(parseNativeBridgeRequest(JSON.stringify({ type, id: '', ids: ['95c8a39f-6611-41c3-9717-6fa1fdecbf8a'] })), null)
})

test('공유 사진의 읽기 및 삭제는 웹 번들의 내부 origin만 허용한다', () => {
  assert.equal(isTrustedWebViewOrigin('https://closet.native/#/closet'), true)
  assert.equal(isTrustedWebViewOrigin('https://closet.native/closet'), true)
  for (const url of [undefined, 'about:blank', 'blob:https://closet.native/id', 'data:text/html,body', 'http://closet.native/', 'https://closet.native.example/', 'https://user@closet.native/']) {
    assert.equal(isTrustedWebViewOrigin(url), false)
  }
})

const firstId = '95c8a39f-6611-41c3-9717-6fa1fdecbf8a'
const secondId = 'a5c8a39f-6611-41c3-9717-6fa1fdecbf8b'
const missingId = 'b5c8a39f-6611-41c3-9717-6fa1fdecbf8c'
const pendingPhotos = [
  { id: firstId, uri: 'file:///private/first.jpg', fileName: 'first.jpg', mimeType: 'image/jpeg' },
  { id: secondId, uri: 'file:///private/second.png', fileName: 'second.png', mimeType: 'image/png' },
]

test('수집함 메타데이터는 원본 URI를 포함하지 않고 선택한 UUID만 원본 조회에 사용한다', () => {
  assert.deepEqual(getSharedWardrobePhotoMetadata(pendingPhotos), [
    { shareId: firstId, fileName: 'first.jpg', mimeType: 'image/jpeg' },
    { shareId: secondId, fileName: 'second.png', mimeType: 'image/png' },
  ])
  assert.deepEqual(selectSharedWardrobePhotoFiles(pendingPhotos, [secondId, missingId, secondId]), {
    photos: [pendingPhotos[1]], skippedCount: 1,
  })
  assert.deepEqual(selectSharedWardrobePhotoFiles(pendingPhotos), { photos: pendingPhotos, skippedCount: 0 })
})

test('썸네일 조회는 선택한 보관 ID만 요청하며 실패·잘못된 형식·초과 크기 결과는 제외한다', async () => {
  const ids = []
  const result = await collectSharedWardrobePhotoThumbnails(pendingPhotos, [missingId, secondId, firstId], async id => {
    ids.push(id)
    if (id === secondId) return 'data:image/jpeg;base64,YQ=='
    throw new Error('cannot decode')
  })
  assert.deepEqual(ids, [secondId, firstId])
  assert.deepEqual(result, [{ shareId: secondId, thumbnailDataUrl: 'data:image/jpeg;base64,YQ==' }])
  for (const invalid of [null, 'file:///private/first.jpg', 'data:image/png;base64,YQ==', 'data:image/jpeg;base64,@@==', 'data:image/jpeg;base64,' + 'AAAA'.repeat(44000)]) {
    assert.deepEqual(await collectSharedWardrobePhotoThumbnails(pendingPhotos, [firstId], async () => invalid), [])
  }
})

test('수집함 API는 목록, 썸네일, 선택 원본을 서로 다른 요청으로 읽으며 조회를 취소할 수 있다', async () => {
  const { window, requests, timers } = harness()
  const inbox = window.ClosetNative.getSharedWardrobePhotoInbox()
  const inboxRequest = requests.at(-1)
  assert.equal(inboxRequest.type, 'closet:native-get-shared-wardrobe-photo-inbox')
  const metadata = { photos: getSharedWardrobePhotoMetadata(pendingPhotos) }
  window.__CLOSET_NATIVE_BRIDGE_RESPONSE__(inboxRequest.id, { ok: true, data: metadata })
  assert.deepEqual(await inbox, metadata)
  const controller = new AbortController()
  const thumbnails = window.ClosetNative.getSharedWardrobePhotoThumbnails([secondId], controller.signal)
  const thumbnailRequest = requests.at(-1)
  assert.equal(thumbnailRequest.type, 'closet:native-get-shared-wardrobe-photo-thumbnails')
  assert.deepEqual(thumbnailRequest.ids, [secondId])
  controller.abort()
  await assert.rejects(thumbnails, { name: 'AbortError' })
  window.__CLOSET_NATIVE_BRIDGE_RESPONSE__(thumbnailRequest.id, { ok: true, data: { photos: [] } })
  const selected = window.ClosetNative.getSharedWardrobePhotos(() => {}, undefined, [secondId])
  const originalRequest = requests.at(-1)
  assert.equal(originalRequest.type, 'closet:native-get-shared-wardrobe-photos')
  assert.deepEqual(originalRequest.ids, [secondId])
  window.__CLOSET_NATIVE_BRIDGE_RESPONSE__(originalRequest.id, { ok: true, data: { status: 'selected', skippedCount: 0 } })
  await selected
  assert.equal(timers.size, 0)
  assert.ok(!requests.some(request => request?.type === 'closet:native-acknowledge-shared-wardrobe-photos'))
})

test('수집함 썸네일은 12장, 선택 원본은 40장 제한 및 UUID를 검증한다', () => {
  const thumbnail = 'closet:native-get-shared-wardrobe-photo-thumbnails'
  const original = 'closet:native-get-shared-wardrobe-photos'
  for (const [type, max] of [[thumbnail, 12], [original, 40]]) {
    const request = { type, id: 'request' }
    assert.ok(parseNativeBridgeRequest(JSON.stringify({ ...request, ids: Array(max).fill(firstId) })))
    for (const ids of [[], ['../file'], ['file:///tmp'], null, Array(max + 1).fill(firstId)]) {
      assert.equal(parseNativeBridgeRequest(JSON.stringify({ ...request, ids })), null)
    }
  }
  assert.ok(parseNativeBridgeRequest(JSON.stringify({ type: original, id: 'legacy-request' })))
  assert.equal(parseNativeBridgeRequest(JSON.stringify({ type: thumbnail, id: 'missing' })), null)
})

function navigationHarness(routerMode, pathname, hash = '', loadKey = 'current') {
  const navigations = []
  const events = []
  const window = {
    ClosetRuntimeConfig: { routerMode },
    __closetBundleLoadKey: loadKey,
    location: { pathname, hash, search: '' },
    history: { state: { idx: 3 }, pushState(state, _title, path) { navigations.push({ state, path }) } },
    dispatchEvent(event) { events.push(event.type) },
  }
  class Event { constructor(type) { this.type = type } }
  return {
    navigations, events,
    run: () => runInContext(createSharedWardrobePhotoNavigationScript('current'), createContext({ window, Event, PopStateEvent: Event })),
  }
}

test('옷장 목록과 편집 중일 수 있는 하위 화면에서 공유 신호는 기존 경로를 바꾸지 않는다', () => {
  for (const args of [['hash', '/', '#/closet?q=shirt'], ['browser', '/closet/item-1'], ['hash', '/', '#/lookbook/new?items=shirt'], ['browser', '/plan/2026-12-05'], ['browser', '/closet/rediscovery']]) {
    const { navigations, events, run } = navigationHarness(...args)
    run()
    assert.deepEqual(navigations, [])
    assert.deepEqual(events, ['closet:native-shared-wardrobe-photos'])
  }
})

test('다른 탭은 옷장으로 이동하며 이전 WebView 문서에서는 신호를 무시한다', () => {
  for (const [mode, pathname, hash, expected] of [
    ['hash', '/', '#/plan', '#/closet?sharedPhotos=1'],
    ['browser', '/lookbook', '', '/closet?sharedPhotos=1'],
  ]) {
    const { navigations, events, run } = navigationHarness(mode, pathname, hash)
    run()
    assert.equal(navigations[0].path, expected)
    assert.equal(navigations[0].state.idx, 4)
    assert.deepEqual(events, ['popstate', 'closet:native-shared-wardrobe-photos'])
  }
  const stale = navigationHarness('hash', '/', '#/plan', 'old')
  stale.run()
  assert.deepEqual(stale.navigations, [])
  assert.deepEqual(stale.events, [])
})
