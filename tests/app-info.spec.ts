import { expect, test } from './support/fixture'

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`${viewport.width}px: 앱 실행 정보와 도움 메뉴를 확인한다`, async ({ page, mockApi }, testInfo) => {
    void mockApi
    await page.setViewportSize(viewport)
    await page.goto('/settings')
    await page.getByRole('link', { name: '앱 정보', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: '앱 정보', exact: true })
    await expect(dialog.getByText('실행 환경', { exact: true })).toBeVisible()
    await expect(dialog.getByText('Web', { exact: true })).toBeVisible()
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
  await expect(dialog.getByText('iOS 18.2', { exact: true })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('app-info-native.png'), animations: 'disabled' })
  await dialog.getByRole('button', { name: '광고 개인정보 설정' }).click()
  await dialog.getByRole('button', { name: /오류 신고하기/ }).click()
  const calls = await page.evaluate(() => (window as unknown as { appInfoTestCalls: string[] }).appInfoTestCalls)
  expect(calls[0]).toBe('ad-privacy')
  const report = new URL(calls[1])
  expect(report.pathname).toBe('/MyeongwuKim/closet/issues/new')
  expect(report.searchParams.get('body')).toContain('앱 버전: 1.2.3')
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/#\/settings$/)
})
