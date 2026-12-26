import { test, expect, createWardrobeItem, createOutfit } from './support/fixture'

test('모바일 주요 화면의 선택 상태와 키보드 탐색, 동작 줄이기를 유지한다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.setFixedTime(new Date('2026-12-02T03:00:00Z'))
  mockApi.wardrobeItems = [
    createWardrobeItem({ id: 'item-1', name: '크림 코튼 셔츠', colorName: '아이보리', colorHex: '#d9d0bf', brandName: 'Studio', seasons: ['spring', 'autumn'] }),
    createWardrobeItem({ id: 'item-2', name: '차콜 와이드 팬츠', category: 'bottom', subcategory: '슬랙스', colorName: '차콜', colorHex: '#343536', seasons: ['autumn', 'winter'] }),
    createWardrobeItem({ id: 'item-3', name: '올리브 울 재킷', category: 'outer', subcategory: '재킷', colorName: '올리브', colorHex: '#63634a', seasons: ['winter'] }),
    createWardrobeItem({ id: 'item-4', name: '브라운 로퍼', category: 'shoes', subcategory: '로퍼', colorName: '브라운', colorHex: '#795844', seasons: ['spring', 'autumn'] }),
  ]
  mockApi.outfits = [createOutfit({ name: '차분한 출근 코디' }), createOutfit({ id: 'outfit-2', name: '주말 레이어드', style: 'minimal', seasons: ['winter'], items: [{ wardrobeItemId: 'item-1', layerOrder: 0 }, { wardrobeItemId: 'item-2', layerOrder: 1 }, { wardrobeItemId: 'item-3', layerOrder: 2 }] })]
  const nav = page.getByRole('navigation', { name: '모바일 주요 메뉴' })

  await page.goto('/plan?view=today')
  await expect(page.getByRole('radio', { name: '일간' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByText('오늘 입을 옷을 골라보세요')).toBeVisible()
  const decision = page.locator('.plan-gallery-card[data-position="center"] .decision-workspace')
  await expect(page.getByRole('button', { name: 'AI 코디 추천', exact: true })).toBeVisible()
  const gallery = page.getByRole('region', { name: '날짜별 착장 갤러리' })
  await expect(gallery.locator('[data-position="center"]')).toHaveAttribute('data-date', '2026-12-02')
  await expect(gallery.locator('[data-position="center"]').getByText('코디 미정', { exact: true })).toBeVisible()
  await expect(decision.getByRole('button', { name: '코디북에서 고르기' })).toBeVisible()
  await expect(decision.getByRole('link', { name: '옷 직접 고르기' })).toBeVisible()
  await expect(nav.locator('[data-tab-indicator]')).toHaveCount(1)
  await expect(page.getByRole('group', { name: '일간 날짜 선택' })).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath('mobile-plan.png'), animations: 'disabled' })
  const view = page.getByRole('radio', { name: '일간' })
  await view.focus()
  await view.press('ArrowRight')
  await expect(page.getByRole('radio', { name: '주간' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('radio', { name: '주간' })).toBeFocused()
  expect(await page.locator('.studio-segmented').first().evaluate((node) => getComputedStyle(node, '::before').transitionDuration)).toBe('0s')

  await nav.getByRole('link', { name: '옷장' }).click()
  await expect(nav.getByRole('link', { name: '옷장' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('button', { name: '크림 코튼 셔츠 옷 상세 보기' })).toBeVisible()
  await expect(page.getByLabel('옷 카테고리').getByRole('button', { name: '전체' })).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: testInfo.outputPath('mobile-closet.png'), animations: 'disabled' })
  const dockBounds = (await nav.boundingBox())!
  const scrollRegion = page.locator('.catalog-scroll-region')
  const regionBounds = (await scrollRegion.boundingBox())!
  expect(regionBounds.y + regionBounds.height).toBeGreaterThan(dockBounds.y)
  expect(await nav.evaluate((node) => CSS.supports('backdrop-filter', 'blur(1px)') ? getComputedStyle(node).backdropFilter : getComputedStyle(node).backgroundColor)).toMatch(/blur\(|rgb\(/)
  await scrollRegion.evaluate((node) => { node.scrollTop = node.scrollHeight })
  const lastCardBounds = (await page.locator('[data-catalog-item]').last().boundingBox())!
  expect(lastCardBounds.y + lastCardBounds.height).toBeLessThanOrEqual(dockBounds.y + 1)
  await scrollRegion.evaluate((node) => { node.scrollTop = 0 })
  await page.getByRole('button', { name: '크림 코튼 셔츠 코디로 선택' }).click()
  await expect(page.getByRole('button', { name: '크림 코튼 셔츠 선택 해제' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '크림 코튼 셔츠 선택 해제' }).click()

  await nav.getByRole('link', { name: '코디북' }).click()
  await expect(page.getByRole('button', { name: '차분한 출근 코디 코디 상세 보기' })).toBeVisible()
  await expect(nav.getByRole('link', { name: '코디북' })).toHaveAttribute('aria-current', 'page')
  await page.screenshot({ path: testInfo.outputPath('mobile-lookbook.png'), animations: 'disabled' })

  await nav.getByRole('link', { name: '설정' }).click()
  await expect(page.getByRole('link', { name: /AI 룩북 프로필/ })).toBeVisible()
  await expect(nav.getByRole('link', { name: '설정' })).toHaveAttribute('aria-current', 'page')
  await page.screenshot({ path: testInfo.outputPath('mobile-settings.png'), animations: 'disabled' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})

test('넓은 화면에서도 주요 메뉴와 카탈로그 필터가 겹치지 않는다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  mockApi.wardrobeItems = Array.from({ length: 8 }, (_, index) => createWardrobeItem({ id: `piece-${index}`, name: `옷장 아이템 ${index + 1}`, category: index % 2 ? 'bottom' : 'top' }))
  await page.goto('/closet')
  const nav = page.getByRole('navigation', { name: '주요 메뉴', exact: true })
  await expect(nav.getByRole('link', { name: '옷장' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('button', { name: '옷장 아이템 1 옷 상세 보기' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('desktop-closet.png'), animations: 'disabled' })
  const category = page.getByRole('radiogroup', { name: '계절 필터' })
  await expect(category.getByRole('radio', { name: '전체' })).toHaveAttribute('aria-checked', 'true')
  await category.getByRole('radio', { name: '전체' }).focus()
  await category.getByRole('radio', { name: '전체' }).press('End')
  await expect(category.getByRole('radio', { name: '겨울' })).toHaveAttribute('aria-checked', 'true')
  await expect(category.getByRole('radio', { name: '겨울' })).toBeFocused()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1440)
})


test('React Bits 하단 메뉴는 모션이 켜진 상태에서도 경로와 선택 표시를 함께 바꾼다', async ({ page, mockApi }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  mockApi.wardrobeItems = [createWardrobeItem({ id: 'motion-test', name: '메뉴 전환 테스트 옷' })]
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/plan')
  const nav = page.getByRole('navigation', { name: '모바일 주요 메뉴' })
  const ink = nav.locator('[data-tab-indicator]')
  await expect(ink).toHaveCount(1)
  await nav.getByRole('link', { name: '옷장' }).click()
  await expect(nav.getByRole('link', { name: '옷장' })).toHaveAttribute('aria-current', 'page')
  await expect(page).toHaveURL(/\/closet$/)
  await expect(page.getByRole('button', { name: '메뉴 전환 테스트 옷 옷 상세 보기' })).toBeVisible()
  await nav.getByRole('link', { name: '코디북' }).focus()
  await nav.getByRole('link', { name: '코디북' }).press('Enter')
  await expect(nav.getByRole('link', { name: '코디북' })).toHaveAttribute('aria-current', 'page')
  await expect(page).toHaveURL(/\/lookbook$/)
  expect(errors).toEqual([])
})


test('하단 유리 메뉴는 뒤쪽 옷의 색이 비치며 고대비 설정에서는 불투명하게 표시한다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce', contrast: 'no-preference' })
  mockApi.wardrobeItems = ['#274b99', '#c64c66', '#33452d', '#bd8d47', '#222431', '#ba344e', '#364e79', '#6c3e83'].map((colorHex, index) =>
    createWardrobeItem({ id: `glass-item-${index}`, name: `색상 테스트 옷 ${index + 1}`, category: 'bottom', colorHex }))
  await page.goto('/closet')
  const nav = page.getByRole('navigation', { name: '모바일 주요 메뉴' })
  await expect(page.locator('[data-catalog-item]')).toHaveCount(8)
  await expect(nav.getByRole('link', { name: '옷장' })).toHaveAttribute('aria-current', 'page')
  const targetPhoto = page.locator('[data-catalog-item] .wardrobe-image').nth(4)
  const photoBounds = (await targetPhoto.boundingBox())!
  const navBounds = (await nav.boundingBox())!
  await page.locator('.catalog-scroll-region').evaluate((node, offset) => { node.scrollTop += offset }, photoBounds.y + photoBounds.height / 2 - navBounds.y - navBounds.height / 2)
  const styles = await nav.evaluate((node) => ({ background: getComputedStyle(node).backgroundColor, blur: getComputedStyle(node).backdropFilter }))
  expect(styles.background).toBe('rgba(255, 255, 255, 0.34)')
  expect(styles.blur).toContain('blur(10px)')
  await page.screenshot({ path: testInfo.outputPath('glass-over-clothes.png'), animations: 'disabled' })
  await page.emulateMedia({ contrast: 'more' })
  await expect(nav).toHaveCSS('backdrop-filter', 'none')
  await expect(nav).toHaveCSS('background-color', 'rgb(255, 253, 249)')
  await nav.getByRole('link', { name: '플래너' }).click()
  await expect(nav.getByRole('link', { name: '플래너' })).toHaveAttribute('aria-current', 'page')
})

test('일간 보기의 선택 표시와 AI 추천, 기온별 기록 탐색을 구분한다', async ({ page, mockApi }, testInfo) => {
  mockApi.plannerEntries = []
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.setFixedTime(new Date('2026-12-02T03:00:00Z'))
  await page.goto('/plan?view=today')

  const view = page.getByRole('radio', { name: '일간' })
  await expect(view).toHaveAttribute('aria-checked', 'true')
  expect(await page.locator('.studio-segmented').first().evaluate(node => getComputedStyle(node, '::before').backgroundColor)).toBe('rgb(69, 51, 46)')

  const recommendation = page.getByRole('button', { name: 'AI 코디 추천', exact: true })
  await expect(recommendation).toHaveCSS('background-image', /linear-gradient\(115deg, rgb\(217, 147, 128\)/)
  await expect(recommendation).toHaveCSS('color', 'rgb(255, 250, 243)')
  const surface = await recommendation.evaluate(node => getComputedStyle(node, '::after').backgroundImage)
  expect(surface).toContain('rgb(73, 44, 43)')
  const history = page.getByRole('button', { name: '기온별 착용 코디 보기', exact: true }).locator('.plan-date-history-cta')
  await expect(history).toHaveCSS('background-color', 'rgb(217, 147, 128)')
  await expect(history).toHaveCSS('color', 'rgb(69, 51, 46)')
  await page.screenshot({ path: testInfo.outputPath('plan-actions.png'), animations: 'disabled' })
})
