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

for (const width of [390, 1440]) {
  test(`${width}px 옷 추가와 제거, 빈 후보 목록 전환에도 조합 보드 크기가 유지된다`, async ({ page, mockApi }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    mockApi.outfits = []
    mockApi.wardrobeItems = [
      createWardrobeItem(),
      createWardrobeItem({ id: 'item-2', name: '바지', category: 'bottom', subcategory: '데님' }),
    ]
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    await page.goto('/lookbook')
    await page.getByRole('button', { name: '새 코디 만들기', exact: true }).click()
    const board = page.locator('.composer-look-canvas__paper')
    const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
    await expect(page.getByText('YOUR LOOK', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: '테스트 셔츠 빠르게 담기' })).toBeVisible()
    const initial = await board.boundingBox()
    for (const action of ['테스트 셔츠 빠르게 담기', '바지 빠르게 담기', '바지 코디에서 빼기', '테스트 셔츠 코디에서 빼기']) {
      await click(action)
      expect.soft(await board.boundingBox(), action).toEqual(initial)
    }
  })
}
