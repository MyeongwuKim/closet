import { createWardrobeItem, expect, test } from './support/fixture'

for (const width of [390, 1440]) {
  test(`${width}px 코디 편집에서 착용 기록과 정렬을 유지한다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    await page.clock.setFixedTime(new Date('2027-01-01T16:00:00Z'))
    mockApi.wardrobeItems = [
      createWardrobeItem({ name: '니트', lastWornAt: '2027-01-01', wearCount: 1 }),
      createWardrobeItem({ id: 'item-2', name: '셔츠', lastWornAt: '2026-12-12', wearCount: 4 }),
      createWardrobeItem({ id: 'item-3', name: '맨투맨' }),
    ]
    await page.goto('/lookbook')
    await page.getByRole('button', { name: '새 코디 만들기', exact: true }).click()
    const quick = page.locator('.studio-quick-rail')
    await expect(quick.locator('.studio-wear')).toHaveText(['어제 착용', '3주 전 착용', '착용 기록 없음'])
    await page.screenshot({ path: testInfo.outputPath('quick.png'), animations: 'disabled' })
    await page.getByRole('button', { name: '옷장 펼치기' }).click()
    const sort = page.getByLabel('옷 정렬')
    const names = page.locator('.studio-wardrobe-grid strong')
    await sort.selectOption('oldest')
    await expect(names).toHaveText(['맨투맨', '셔츠', '니트'])
    await sort.selectOption('count')
    await expect(names).toHaveText(['맨투맨', '니트', '셔츠'])
    await sort.selectOption('latest')
    await expect(names).toHaveText(['니트', '셔츠', '맨투맨'])
    await page.screenshot({ path: testInfo.outputPath('wardrobe.png'), animations: 'disabled' })
    await sort.selectOption('default')
    await page.getByRole('button', { name: '니트 코디에 추가' }).click()
    await expect(page.getByLabel('담은 옷 착용 기록')).toContainText('니트어제 착용')
    await page.screenshot({ path: testInfo.outputPath('selected.png'), animations: 'disabled' })
    await page.getByRole('button', { name: '옷장 펼치기' }).click()
    await expect(page.getByLabel('현재 착장').getByText('어제 착용')).toBeVisible()
  })
}
