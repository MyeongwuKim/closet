import { expect, test } from './support/fixture'

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`${viewport.width}px: 앱 실행 정보와 도움 메뉴를 확인한다`, async ({ page, mockApi }, testInfo) => {
    void mockApi
    await page.setViewportSize(viewport)
    await page.goto('/settings')
    await page.getByRole('link', { name: '앱 정보', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: '앱 정보', exact: true })
    await expect(dialog.getByText('실행 환경', { exact: true })).not.toBeVisible()
    await expect(dialog.getByText('앱 버전', { exact: true })).toHaveCount(0)
    const version = dialog.getByRole('button', { name: /웹 버전/ })
    await version.click()
    const details = page.getByRole('dialog', { name: '상세 정보' })
    await expect(details).not.toBeVisible()
    await version.press('Enter')
    await expect(details).toBeVisible()
    await expect(details.getByText('실행 환경', { exact: true })).toBeVisible()
    await expect(details.getByText('Web', { exact: true })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(details).not.toBeVisible()
    await expect(version).toBeFocused()
    await expect(dialog.getByRole('button', { name: /오류 신고하기/ })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath(`app-info-${viewport.width}.png`), animations: 'disabled' })
    await dialog.getByRole('link', { name: '앱 정보 닫기' }).click()
    await expect(page.getByRole('link', { name: '앱 정보', exact: true })).toBeVisible()
  })
}

test('앱에서 실제 실행 정보 및 지원 기능을 표시하고 오류 신고에는 실행 정보만 첨부한다', async ({ page, mockApi }, testInfo) => {
  void mockApi
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    const calls: string[] = []
    Object.assign(window, {
      appInfoTestCalls: calls,
      ClosetRuntimeConfig: { isNativeWebView: true, webBundleVersion: 'test-bundle' },
      ClosetNative: {
        getAppInfo: async () => ({
          platform: 'ios', osVersion: '18.2', appVersion: '1.2.3', buildVersion: '42',
          capabilities: ['ad-privacy'], permissions: {},
        }),
        openAdPrivacyOptions: async () => { calls.push('ad-privacy') },
        openExternalUrl: async (url: string) => { calls.push(url) },
      },
    })
  })
  await page.goto('/#/settings/app-info')
  const dialog = page.getByRole('dialog', { name: '앱 정보' })
  await expect(dialog.getByText('1.2.3', { exact: true })).toBeVisible()
  await expect(dialog.getByText('test-bundle', { exact: true })).toBeVisible()
  await expect(dialog.getByText('웹 번들 버전')).toHaveCount(0)
  await expect(dialog.getByText('iOS 18.2', { exact: true })).not.toBeVisible()
  await expect(dialog.getByText('빌드 번호')).not.toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('app-info-native.png'), animations: 'disabled' })
  const details = page.getByRole('dialog', { name: '상세 정보' })
  for (const label of ['앱 버전', '웹 버전']) {
    const trigger = dialog.getByRole('button', { name: new RegExp(label) })
    await trigger.hover()
    await page.mouse.down()
    await page.mouse.move(48, 130)
    await page.mouse.up()
    await trigger.hover()
    await page.mouse.down()
    await expect(details).toBeVisible()
    await page.mouse.up()
    await expect(details.getByText('iOS 앱', { exact: true })).toBeVisible()
    await expect(details.getByText('42', { exact: true })).toBeVisible()
    await expect(details.getByText('iOS 18.2', { exact: true })).toBeVisible()
    if (label === '앱 버전') {
      await page.screenshot({ path: testInfo.outputPath('app-info-details.png'), animations: 'disabled' })
      await details.getByRole('button', { name: '확인' }).click()
    } else await page.mouse.click(10, 20)
    await expect(details).not.toBeVisible()
    await expect(trigger).toBeFocused()
  }
  await dialog.getByRole('button', { name: '광고 개인정보 설정' }).click()
  await dialog.getByRole('button', { name: /오류 신고하기/ }).click()
  const calls = await page.evaluate(() => (window as unknown as { appInfoTestCalls: string[] }).appInfoTestCalls)
  expect(calls[0]).toBe('ad-privacy')
  const report = new URL(calls[1])
  expect(report.pathname).toBe('/MyeongwuKim/closet/issues/new')
  expect(report.searchParams.get('body')).toContain('앱 버전: 1.2.3')
  for (const line of ['실행 환경: iOS 앱', '빌드 번호: 42', 'OS 버전: iOS 18.2', '웹 번들 버전: test-bundle']) {
    expect(report.searchParams.get('body')).toContain(line)
  }
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/#\/settings$/)
})

test.describe('모바일 버전 정보', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 480 } })

  test('스크롤 동작은 취소하고 제자리에서 길게 누르면 상세 정보를 연다', async ({ page, mockApi }) => {
    void mockApi
    await page.goto('/settings/app-info')
    const version = page.getByRole('button', { name: /웹 버전/ })
    await version.scrollIntoViewIfNeeded()
    const point = await version.evaluate(element => {
      const bounds = element.getBoundingClientRect()
      return { x: bounds.x + 50, y: bounds.y + bounds.height / 2 }
    })
    const details = page.getByRole('dialog', { name: '상세 정보' })
    const session = await page.context().newCDPSession(page)
    const start = () => session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
    const end = () => session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await start()
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove', touchPoints: [{ ...point, y: point.y - 35 }],
    })
    // 손가락을 뗄 때까지 길게 누르기 기준 시간을 넘겨도 팝업이 열리지 않아야 한다.
    await page.waitForTimeout(650)
    await expect(details).not.toBeVisible()
    await end()
    await version.scrollIntoViewIfNeeded()
    point.y = await version.evaluate(element => element.getBoundingClientRect().y + 20)
    await start()
    await expect(details).toBeVisible()
    await end()
    await expect(details.getByRole('button', { name: '확인' })).toBeInViewport()
  })
})
