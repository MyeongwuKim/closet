import { expect, test } from './support/fixture'

const menuGroups = [
  { name: '옷장 관리', links: [['옷장 통계', '/settings/statistics']] },
  { name: '알림 및 환경', links: [['푸시 알림', '/settings/notifications'], ['날씨 및 위치', '/settings/weather-location']] },
  { name: '계정 및 앱', links: [['계정 관리', '/settings/account'], ['앱 정보', '/settings/app-info']] },
] as const

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`${viewport.width}px: 설정 메뉴를 세 그룹에서 같은 높이로 탐색한다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.route('**/graphql', async route => {
      if (!route.request().postDataJSON().query.includes('query WardrobeStatistics')) return route.fallback()
      await route.fulfill({ json: { data: { wardrobeStatistics: {
        totalItems: 0, totalOutfits: 0, wearRecordCount: 0, unwornCount: 0, unwornOutfitCount: 0,
        throughDate: '2026-12-25', categories: [], colors: [], wornStyles: [], mostWorn: [], mostWornOutfits: [],
      } } } })
    })
    await page.goto('/settings')
    const menu = page.getByRole('navigation', { name: '설정 메뉴' })
    await expect(menu.getByRole('link')).toHaveCount(6)
    for (const group of menuGroups) {
      const region = menu.getByRole('region', { name: group.name, exact: true })
      await expect(region.getByRole('link')).toHaveText(group.links.map(([name]) => name))
    }
    const rows = await menu.locator('.settings-menu-row').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().height))
    expect(Math.max(...rows) - Math.min(...rows)).toBeLessThanOrEqual(1)
    expect(Math.min(...rows)).toBeGreaterThanOrEqual(44)
    expect(await menu.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
    await expect(menu.getByRole('link', { name: '앱 정보' })).toBeInViewport({ ratio: 1 })
    if (viewport.width === 390) {
      const last = (await menu.getByRole('link', { name: '앱 정보' }).boundingBox())!
      const dock = (await page.locator('.color-lab-dock').boundingBox())!
      expect(last.y + last.height).toBeLessThanOrEqual(dock.y)
    }
    await page.screenshot({ path: testInfo.outputPath('settings.png'), animations: 'disabled' })

    const routes = [['AI 룩북 프로필', '/settings/style-profile'], ...menuGroups.map(group => group.links).flat()] as const
    for (const [name, path] of routes) {
      await menu.getByRole('link', { name, exact: name !== 'AI 룩북 프로필' }).click()
      await expect(page).toHaveURL(new RegExp(path + '$'))
      if (path === '/settings/statistics') await expect(page.getByText('아직 옷장에 옷이 없어요', { exact: true })).toBeVisible()
      await page.goBack()
      await expect(page).toHaveURL(/\/settings$/)
      await expect(menu).toBeVisible()
    }
    expect(mockApi.unexpectedRequests).toEqual([])
  })
}
