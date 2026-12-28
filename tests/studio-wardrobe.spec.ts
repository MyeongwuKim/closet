import { createWardrobeItem, expect, test } from './support/fixture'

for (const width of [390, 1440]) {
  test(`${width}px: 공통 옷장에서 계절·기온·태그를 유지하며 열 수를 바꾸고 코디를 편집한다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    const pants = Array.from({ length: 10 }, (_, i) => createWardrobeItem({
      id: 'pants-' + i, name: '출근 바지 ' + i, category: 'bottom', subcategory: '슬랙스',
      tags: i === 9 ? [] : ['출근'], seasons: ['autumn'], colorName: '차콜', colorHex: '#363635',
    }))
    mockApi.wardrobeItems = [createWardrobeItem({ id: 'shirt', name: '베이지 셔츠', colorHex: '#cdb69a' }),
      createWardrobeItem({ id: 'other', name: '다른 셔츠' }), ...pants]
    let pages = 0
    await page.route('**/graphql', async route => {
      const { query, variables } = route.request().postDataJSON()
      if (!query.includes('query TemperatureWearHistoryStudio')) return route.fallback()
      pages++
      const first = !variables.input.cursor
      await route.fulfill({ json: { data: { temperatureWearHistory: {
        items: [{ records: [{ temperatureC: first ? 15 : 10 }], outfit: {
          items: (first ? pants.slice(0, 1) : pants.slice(1)).map(item => ({ wardrobeItemId: item.id })),
        } }],
        hasNextPage: first, nextCursor: first ? 'next' : null,
      } } } })
    })
    await page.goto('/lookbook/new?items=shirt')
    const compact = page.getByRole('region', { name: '옷장 빠른 선택' })
    const full = page.getByRole('dialog', { name: '하의 옷 선택' })
    const filters = page.getByRole('dialog', { name: '옷장 필터' })
    await compact.getByRole('button', { name: '옷장 필터' }).click()
    await filters.getByRole('radio', { name: '가을' }).click()
    await filters.getByRole('button', { name: '초기화', exact: true }).click()
    await expect(filters.getByRole('radio', { name: '전체' })).toHaveAttribute('aria-checked', 'true')
    await filters.getByRole('radio', { name: '가을' }).click()
    expect(pages).toBe(0)
    await filters.getByRole('button', { name: '10~15℃ 미만' }).click()
    await expect(filters.getByRole('button', { name: '9개 옷 보기' })).toBeVisible()
    expect(pages).toBe(2)
    await page.screenshot({ path: testInfo.outputPath('quick-filters.png'), animations: 'disabled' })
    await filters.getByRole('button', { name: '9개 옷 보기' }).click()
    await compact.getByRole('button', { name: '옷장 펼치기' }).click()
    await expect(full.getByRole('radio', { name: '가을' })).toHaveAttribute('aria-checked', 'true')
    await full.getByRole('button', { name: '옷장 필터' }).click()
    await expect(filters.getByRole('radiogroup')).toHaveCount(0)
    await page.screenshot({ path: testInfo.outputPath('full-filters.png'), animations: 'disabled' })
    await filters.getByRole('button', { name: '태그' }).click()
    await filters.getByRole('button', { name: '#출근' }).click()
    await filters.getByRole('button', { name: '8개 옷 보기' }).click()
    const grid = full.locator('.studio-wardrobe-grid')
    await expect(grid.getByRole('button')).toHaveCount(8)
    await page.screenshot({ path: testInfo.outputPath('full-grid.png'), animations: 'disabled' })
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await full.getByRole('button', { name: '2열 보기' }).click()
    const motion = () => grid.evaluate(node => node.getAnimations({ subtree: true }).map(animation => animation.effect?.getTiming().duration))
    expect(await motion()).toContain(275)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await full.getByRole('button', { name: '3열 보기' }).click()
    expect(await motion()).not.toContain(275)
    await full.getByRole('button', { name: '출근 바지 1 코디에 추가' }).click()
    await page.getByRole('button', { name: '코디 저장하기' }).click()
    const name = page.getByRole('textbox', { name: '코디 이름' })
    await name.fill('가을 출근')
    await page.getByRole('button', { name: '코디 수정', exact: true }).click()
    await page.getByRole('button', { name: '코디 저장하기' }).click()
    await expect(name).toHaveValue('가을 출근')
    await page.getByRole('button', { name: '코디 수정', exact: true }).click()
    await page.getByRole('button', { name: /베이지 셔츠.*아이템 바꾸기/ }).click()
    await expect(page.getByRole('dialog', { name: '상의 옷 선택' })).toHaveCount(0)
    await expect(compact).toContainText('상의 교체')
    await page.getByRole('button', { name: '선택한 아이템 모두 해제' }).click()
    await compact.getByRole('button', { name: '옷장 펼치기' }).click()
    await expect(page.getByRole('dialog', { name: '전체 옷 선택' })).toBeVisible()
    expect(errors).toEqual([])
  })
}

test('빈 칸과 채운 칸은 빠른 선택만 전환하고 전체 보기를 눌러야 옷장이 열린다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  mockApi.wardrobeItems.push(createWardrobeItem({ id: 'new-shirt', name: '체크 셔츠' }))
  await page.goto('/lookbook/new')
  const quick = page.getByRole('region', { name: '옷장 빠른 선택' })
  const popup = page.getByRole('dialog', { name: /옷 선택$/ })
  await page.getByRole('button', { name: '하의 아이템 고르기' }).click()
  await expect(popup).toHaveCount(0)
  await expect(quick.getByRole('button', { name: '테스트 바지 빠르게 담기' })).toBeVisible()
  await expect(quick.getByText('테스트 셔츠')).toHaveCount(0)
  await page.getByRole('button', { name: '상의·원피스 아이템 고르기' }).click()
  await quick.getByRole('button', { name: '테스트 셔츠 빠르게 담기' }).click()
  await page.getByRole('button', { name: /테스트 셔츠.*아이템 바꾸기/ }).click()
  await expect(popup).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath('quick-replace.png'), animations: 'disabled' })
  await quick.getByRole('button', { name: '체크 셔츠 아이템으로 바꾸기' }).click()
  await expect(page.getByRole('button', { name: '체크 셔츠 코디에서 빼기' })).toBeVisible()
  await quick.getByRole('button', { name: '옷장 펼치기' }).click()
  await expect(popup).toBeVisible()
})

test.describe('옷장 드래그', () => {
  test.use({ hasTouch: true })

  test('짧게 올리면 복귀하고 목록 맨 위에서만 접히며 다시 열어도 검색과 열 수를 유지한다', async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 })
    mockApi.wardrobeItems = Array.from({ length: 30 }, (_, i) => createWardrobeItem({ id: 'shirt-' + i, name: '셔츠 ' + i }))
    await page.goto('/lookbook/new')
    const quick = page.locator('.studio-quick-heading')
    const full = page.getByRole('dialog', { name: /옷 선택$/ })
    await expect(quick).toBeVisible()
    const session = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', y = 0) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 195, y }] })
    const top = await quick.evaluate(el => el.getBoundingClientRect().top + 7)
    const closedY = await page.locator('.studio-quick').evaluate(el => el.getBoundingClientRect().top)
    await touch('touchStart', top)
    await touch('touchMove', top - 26)
    await touch('touchEnd')
    await expect(page.locator('.studio-wardrobe')).toHaveCount(0)
    await touch('touchStart', top)
    await touch('touchMove', top - 190)
    await expect.poll(() => page.locator('.studio-wardrobe').evaluate(el => el.getBoundingClientRect().top)).toBeCloseTo(closedY - 190, 0)
    await page.screenshot({ path: testInfo.outputPath('drag.png') })
    await touch('touchEnd')
    await expect(full).toBeVisible()
    await expect(full.getByRole('button', { name: '옷장 닫기' })).toBeFocused()
    const search = full.getByRole('searchbox')
    await search.click()
    await search.fill('셔츠')
    await expect(search).toHaveValue('셔츠')
    await expect(search).toHaveCSS('outline-style', 'none')
    await page.keyboard.press('Tab')
    await expect(full.getByRole('button', { name: '옷장 필터' })).toHaveCSS('outline-style', 'solid')
    const two = full.getByRole('button', { name: '2열 보기' })
    await two.click()
    await expect(two).toHaveCSS('outline-style', 'none')
    const grid = full.locator('.studio-wardrobe-grid')
    await grid.evaluate(el => new Promise<void>(resolve => {
      el.addEventListener('scrollend', () => resolve(), { once: true })
      el.scrollTop = 800
    }))
    const scrollEnd = grid.evaluate(el => new Promise<void>(resolve => el.addEventListener('scrollend', () => resolve(), { once: true })))
    await touch('touchStart', 480)
    await touch('touchMove', 650)
    await touch('touchEnd')
    await scrollEnd
    await expect.poll(() => grid.evaluate(el => el.scrollTop)).toBeLessThan(800)
    await expect(full).toBeVisible()
    await grid.evaluate(el => new Promise<void>(resolve => {
      if (!el.scrollTop) return resolve()
      el.addEventListener('scrollend', () => resolve(), { once: true })
      el.scrollTop = 0
    }))
    await touch('touchStart', 480)
    await touch('touchMove', 650)
    await touch('touchEnd')
    await expect(full).toHaveCount(0)
    await page.getByRole('button', { name: '옷장 펼치기' }).click()
    await expect(two).toHaveAttribute('aria-pressed', 'true')
    await expect(full.getByRole('searchbox')).toHaveValue('셔츠')
  })
})
