import assert from 'node:assert/strict'
import test from 'node:test'
import { getWardrobeSplashBottomInset, getWardrobeSplashOffset, WARDROBE_LOADING_STATUS_BOTTOM } from '../src/components/wardrobe/wardrobeSplashLayout.ts'

test('Safe Area 높이가 달라도 로그인 옷장의 시작 위치는 전체 창 중앙이다', () => {
  const loginHeroCenter = 16 + 220 / 2
  for (const { height, top } of [{ height: 926, top: 47 }, { height: 852, top: 59 }, { height: 667, top: 20 }]) {
    assert.equal(top + loginHeroCenter + getWardrobeSplashOffset(height, top, loginHeroCenter), height / 2)
  }
})

test('새 Safe Area가 아직 적용되지 않은 WebView에서도 로그인 워드마크의 창 좌표를 유지한다', () => {
  for (const { windowHeight, top, bottom } of [
    { windowHeight: 926, top: 47, bottom: 34 },
    { windowHeight: 852, top: 59, bottom: 34 },
    { windowHeight: 667, top: 20, bottom: 0 },
  ]) {
    const viewportHeight = windowHeight - top - bottom
    const measuredInset = getWardrobeSplashBottomInset(windowHeight, top, viewportHeight)
    const loginStatusBottom = top + viewportHeight - WARDROBE_LOADING_STATUS_BOTTOM
    const webViewStatusBottom = windowHeight - (WARDROBE_LOADING_STATUS_BOTTOM + measuredInset)
    assert.equal(measuredInset, bottom)
    assert.equal(webViewStatusBottom, loginStatusBottom)
  }
})
