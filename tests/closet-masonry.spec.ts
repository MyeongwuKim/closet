import { createWardrobeItem, expect, test } from './support/fixture'

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`${viewport.width}px: Masonry 옷장과 빠른 보기, 대분류·세부 종류가 연결된다`, async ({ page, mockApi }) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    mockApi.wardrobeItems = [
      createWardrobeItem({ id: 'jacket', name: '왁스 재킷', category: 'outer', subcategory: '재킷', seasons: ['autumn', 'winter'], brandName: 'TEST LABEL' }),
      createWardrobeItem({ id: 'knit', name: '케이블 니트', category: 'top', subcategory: '니트', seasons: ['winter'] }),
      createWardrobeItem({ id: 'trousers', name: '울 슬랙스', category: 'bottom', subcategory: '슬랙스', seasons: ['winter'] }),
      createWardrobeItem({ id: 'loafer', name: '페니 로퍼', category: 'shoes', subcategory: '로퍼', seasons: ['spring', 'autumn'] }),
      createWardrobeItem({ id: 'shirt', name: '코튼 셔츠', category: 'top', subcategory: '셔츠', seasons: ['spring', 'winter'] }),
      ...Array.from({ length: 7 }, (_, index) => createWardrobeItem({ id: `extra-${index}`, name: `추가 옷 ${index + 1}`, category: index % 2 ? 'bottom' : 'outer', subcategory: index % 2 ? '슬랙스' : '재킷' })),
    ]
    await page.goto('/closet')
    const grid = page.locator('.closet-masonry-grid')
    const cards = grid.locator('.closet-gallery-card')
    await expect(cards).toHaveCount(12)
    const checkLayout = async (columns: number) => {
      await expect.poll(() => grid.evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length)).toBe(columns)
      const bounds = await cards.evaluateAll((elements) => elements.map((element) => {
        const rect = element.getBoundingClientRect()
        return { x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom }
      }))
      for (const [index, a] of bounds.entries()) {
        for (const b of bounds.slice(index + 1)) {
          expect(a.right <= b.x + 1 || b.right <= a.x + 1 || a.bottom <= b.y + 1 || b.bottom <= a.y + 1).toBe(true)
        }
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
    await checkLayout(viewport.width === 390 ? 2 : 4)
    if (viewport.width === 1440) {
      await page.setViewportSize({ width: 390, height: 844 })
      await checkLayout(2)
      await page.setViewportSize(viewport)
      await checkLayout(4)
    }

    const first = cards.first().getByRole('button', { name: /옷 상세 보기/ })
    const secondName = await cards.nth(1).locator('.closet-card-name').textContent()
    await first.scrollIntoViewIfNeeded()
    const list = page.getByRole('region', { name: '옷장 목록', exact: true })
    const scrollBefore = await list.evaluate((element) => element.scrollTop)
    await first.click()
    const focus = page.getByRole('dialog', { name: '옷 빠른 보기' })
    await expect(focus).toBeVisible()
    await expect(page).toHaveURL('/closet')
    await expect(focus.getByRole('button', { name: '이전 옷' })).toBeDisabled()
    await focus.getByRole('button', { name: '다음 옷' }).click()
    await expect(focus.getByRole('heading')).toHaveText(secondName!)
    await focus.getByRole('button', { name: '코디로 선택', exact: true }).click()
    await expect(focus.getByRole('button', { name: '선택 해제', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Escape')
    await expect(focus).toHaveCount(0)
    await expect(first).toBeFocused()
    expect(await list.evaluate((element) => element.scrollTop)).toBe(scrollBefore)
    await expect(cards.nth(1)).toHaveAttribute('data-selected', 'true')

    const categories = page.getByLabel('옷 카테고리')
    const toolbar = page.locator('.closet-results-toolbar')
    const before = (await toolbar.boundingBox())!.y
    await categories.getByRole('button', { name: '상의', exact: true }).click()
    const picker = page.getByRole('group', { name: '상의 세부 종류' })
    await expect(picker.getByRole('button', { name: '상의 전체' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('group', { name: '옷 카테고리' })).toHaveCount(0)
    expect((await toolbar.boundingBox())!.y).toBeCloseTo(before)
    await picker.getByRole('button', { name: '니트', exact: true }).click()
    await expect(picker.getByRole('button', { name: '니트' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: '케이블 니트 옷 상세 보기' })).toBeVisible()
    await expect(page.getByRole('button', { name: '코튼 셔츠 옷 상세 보기' })).toHaveCount(0)
    await picker.getByRole('button', { name: '셔츠', exact: true }).click()
    await expect(page.getByRole('button', { name: '코튼 셔츠 옷 상세 보기' })).toBeVisible()
    await expect(page.getByRole('button', { name: '케이블 니트 옷 상세 보기' })).toHaveCount(0)
    await page.getByRole('button', { name: '코튼 셔츠 옷 상세 보기' }).click()
    await focus.getByRole('button', { name: '상세 보기', exact: true }).click()
    await expect(page).toHaveURL(/\/closet\/shirt\?.*category=top.*subcategory=/)
    await page.getByRole('button', { name: '내 옷장으로 돌아가기' }).click()
    await expect(focus).toHaveCount(0)
    await expect(page.getByRole('button', { name: '코튼 셔츠 옷 상세 보기' })).toBeVisible()
  })
}

test('종류가 많은 옷장에서는 목록을 밀지 않고 좌우로 탐색한다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  mockApi.wardrobeItems = (['top', 'bottom', 'outer', 'midlayer', 'dress', 'shoes', 'accessory', 'other'] as const).map((category, index) =>
    createWardrobeItem({ id: `kind-${index}`, name: `종류별 옷 ${index + 1}`, category }),
  )
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/graphql', async (route) => {
    if (route.request().postDataJSON().query.includes('query WardrobeFilterOptions')) await gate
    await route.fallback()
  })
  try {
    await page.goto('/closet')
    const firstPhoto = page.locator('.closet-masonry-grid .collection-photo').first()
    await expect(firstPhoto).toBeVisible()
    const top = (await firstPhoto.boundingBox())!.y
    release()
    const next = page.getByRole('button', { name: '다음 옷 종류', exact: true })
    const previous = page.getByRole('button', { name: '이전 옷 종류', exact: true })
    const rail = page.getByRole('group', { name: '옷 카테고리' })
    await expect(next).toBeVisible()
    await expect(previous).toBeHidden()
    const bounds = (await rail.boundingBox())!
    const right = (await next.boundingBox())!
    expect(right.x + right.width).toBeCloseTo(bounds.x + bounds.width, 0)
    expect((await firstPhoto.boundingBox())!.y).toBeCloseTo(top, 0)
    await page.screenshot({ path: testInfo.outputPath('closet-overflow-categories.png'), animations: 'disabled' })
    await next.click()
    await expect(previous).toBeVisible()
    await expect(next).toBeVisible()
    expect((await previous.boundingBox())!.x).toBeCloseTo(bounds.x, 0)
    await page.locator('.closet-category-rail').screenshot({ path: testInfo.outputPath('middle.png') })
    await next.click()
    await expect(next).toBeHidden()
    await expect(previous).toBeVisible()
    await page.locator('.closet-category-rail').screenshot({ path: testInfo.outputPath('end.png') })
    await previous.click()
    await expect(next).toBeVisible()
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect(previous).toBeHidden()
    await expect(next).toBeHidden()
    await page.locator('.closet-category-rail').screenshot({ path: testInfo.outputPath('wide.png') })
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(next).toBeVisible()
    await page.getByLabel('옷 카테고리').getByRole('button', { name: '기타', exact: true }).click()
    await expect(page).toHaveURL(/category=other/)
    await expect(page.getByRole('button', { name: '종류별 옷 8 옷 상세 보기' })).toBeVisible()
  } finally {
    release()
  }
})

test('세부 종류를 가로로 넘겨도 뒤로가기는 고정되고 선택을 해제한 뒤 대분류로 돌아간다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const kinds = ['티셔츠', '셔츠', '니트', '맨투맨', '후드티', '블라우스', '폴로 셔츠']
  mockApi.wardrobeItems = kinds.map((subcategory, index) =>
    createWardrobeItem({ id: String(index), name: '데일리 ' + subcategory, category: 'top', subcategory }),
  )
  await page.goto('/closet')
  const top = page.getByRole('group', { name: '옷 카테고리' }).getByRole('button', { name: '상의', exact: true })
  await top.click()
  const picker = page.getByRole('group', { name: '상의 세부 종류' })
  const back = picker.getByRole('button', { name: '큰 카테고리로 돌아가기' })
  await expect(back).toBeFocused()
  await expect(back).toBeInViewport({ ratio: 1 })
  const left = (await page.locator('.closet-category-rail').boundingBox())!.x
  await expect.poll(async () => (await back.boundingBox())!.x).toBeCloseTo(left)
  const last = picker.getByRole('button', { name: '폴로 셔츠' })
  await last.scrollIntoViewIfNeeded()
  await last.click()
  await expect(last).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: '데일리 폴로 셔츠 옷 상세 보기' })).toBeVisible()
  expect((await back.boundingBox())!.x).toBeCloseTo(left)
  await page.screenshot({ path: testInfo.outputPath('subcategory-scroll.png'), animations: 'disabled' })
  await last.click()
  await expect(page).toHaveURL('/closet?category=top')
  await expect(picker.getByRole('button', { name: '상의 전체' })).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: testInfo.outputPath('subcategory-all.png'), animations: 'disabled' })
  await back.click()
  await expect(top).toBeFocused()
  await expect(page).toHaveURL('/closet')
})

for (const width of [390, 1440]) {
  test(`${width}px: 이름 길이와 브랜드 유무가 달라도 빠른 보기와 탐색 버튼 위치가 유지된다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    mockApi.wardrobeItems = [
      createWardrobeItem({ id: 'short', name: 'blucher 08 leather brown', brandName: '그라더스' }),
      createWardrobeItem({ id: 'long', name: 'moccasin 02 leather taupe (men)', brandName: '그라더스', colorDetailName: '라이트 그레이시 파스텔 스카이 블루' }),
      createWardrobeItem({ id: 'plain', name: '셔츠', brandName: null }),
    ]
    await page.goto('/closet')
    await page.locator('.closet-gallery-card').first().getByRole('button', { name: /옷 상세 보기/ }).click()
    const dialog = page.getByRole('dialog', { name: '옷 빠른 보기' })
    const next = dialog.getByRole('button', { name: '다음 옷' })
    await expect(next).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const bounds = async () => [await dialog.boundingBox(), await next.boundingBox()]
    const photo = dialog.locator('.closet-focus-photo')
    const imageBox = (await photo.boundingBox())!
    const arrowBox = (await next.boundingBox())!
    expect(arrowBox.y + arrowBox.height / 2).toBeCloseTo(imageBox.y + imageBox.height / 2, 0)
    await expect(dialog.getByText('1 / 3')).toBeVisible()
    const initial = await bounds()
    const brand = dialog.getByText('그라더스')
    const brandPosition = await brand.boundingBox()
    await page.screenshot({ path: testInfo.outputPath('short-' + width + '.png') })
    await next.click()
    await expect(dialog.getByRole('heading')).toHaveText('moccasin 02 leather taupe (men)')
    await expect(dialog.getByText('2 / 3')).toBeVisible()
    await expect(brand).toBeVisible()
    expect(await brand.boundingBox()).toEqual(brandPosition)
    expect(await bounds()).toEqual(initial)
    await page.screenshot({ path: testInfo.outputPath('focus-' + width + '.png') })
    await next.click()
    await expect(next).toBeDisabled()
    await expect(brand).toHaveCount(0)
    expect(await bounds()).toEqual(initial)
    await dialog.getByRole('button', { name: '이전 옷' }).click()
    await expect(next).toBeEnabled()
    expect(await bounds()).toEqual(initial)
  })
}
