import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { getWebBundleLoadingReveal } from '../src/webBundle/webBundleLoadingPresentation.ts'
import { getWardrobeSplashBottomInset, WARDROBE_HERO_SIZE, WARDROBE_LOADING_STATUS_BOTTOM } from '../src/components/wardrobe/wardrobeSplashLayout.ts'

const config = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8')).expo
const splash = config.plugins.find((entry) => Array.isArray(entry) && entry[0] === 'expo-splash-screen')[1]

test('정적 스플래시와 동적 로고가 같은 이미지·캔버스 크기를 사용한다', () => {
  assert.equal(splash.backgroundColor, '#D99380')
  assert.equal(splash.imageWidth, WARDROBE_HERO_SIZE)
  assert.equal(splash.image, './assets/studio-rail-splash.png')
  const hero = readFileSync(new URL('../src/components/wardrobe/WardrobeProgressHero.tsx', import.meta.url), 'utf8')
  assert.ok(hero.includes("require('../../../assets/studio-rail-splash.png')"))
  const image = readFileSync(new URL('../assets/studio-rail-splash.png', import.meta.url))
  assert.equal(image.readUInt32BE(16), WARDROBE_HERO_SIZE * 3)
  assert.equal(image.readUInt32BE(20), WARDROBE_HERO_SIZE * 3)
  assert.equal(image[25], 6)
  const inverse = readFileSync(new URL('../assets/studio-rail-splash-inverse.png', import.meta.url))
  assert.equal(inverse.readUInt32BE(16), image.readUInt32BE(16))
  assert.equal(inverse.readUInt32BE(20), image.readUInt32BE(20))
  assert.equal(inverse[25], 6)
})

test('앱 아이콘은 불투명하고 Android 적응형 아이콘의 전경은 투명하다', () => {
  const icon = readFileSync(new URL('../assets/app-icon.png', import.meta.url))
  const adaptive = readFileSync(new URL('../assets/app-icon-adaptive.png', import.meta.url))
  assert.equal(config.icon, './assets/app-icon.png')
  assert.equal(config.android.adaptiveIcon.foregroundImage, './assets/app-icon-adaptive.png')
  assert.equal(config.android.adaptiveIcon.backgroundColor, '#D99380')
  for (const image of [icon, adaptive]) {
    assert.equal(image.readUInt32BE(16), 1024)
    assert.equal(image.readUInt32BE(20), 1024)
  }
  assert.equal(icon[25], 2)
  assert.equal(adaptive[25], 6)
})

test('새 Safe Area가 아직 적용되지 않은 WebView에서도 로그인 로딩 안내의 창 좌표를 유지한다', () => {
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

test('로딩 영역은 실제 진행 단계에 맞게 확장하고 첫 프레임 이전에는 닫힌 패널을 유지한다', () => {
  const values = [
    getWebBundleLoadingReveal('preparing', 0.06, true),
    getWebBundleLoadingReveal('checking', 0.16, true),
    getWebBundleLoadingReveal('downloading', 0.26, true),
    getWebBundleLoadingReveal('verifying', 0.68, true),
    getWebBundleLoadingReveal('extracting', 0.76, true),
    getWebBundleLoadingReveal('applying', 0.91, true),
    getWebBundleLoadingReveal('loading', 0.94, true),
    getWebBundleLoadingReveal('ready', 1, true),
  ]
  assert.deepEqual(values, [...values].sort((a, b) => a - b))
  assert.ok(values.every((value) => value >= 0 && value < 1))
  assert.equal(getWebBundleLoadingReveal('downloading', NaN, true), 0)
  assert.equal(getWebBundleLoadingReveal('downloading', -1, true), 0)
  assert.equal(getWebBundleLoadingReveal('rollback', 1, true), 0.72)
})

test('일반 실행과 로그인 직후에는 실제 첫 화면이 준비되기 전까지 문을 펼치지 않는다', () => {
  assert.equal(getWebBundleLoadingReveal('checking', 0.16, false), 0)
  assert.equal(getWebBundleLoadingReveal('loading', 0.94, false), 0)
  assert.equal(getWebBundleLoadingReveal('ready', 1, false), 0)
  assert.equal(getWebBundleLoadingReveal('downloading', 0.26, true), 0.26)
})
