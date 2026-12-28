import { readFileSync } from 'node:fs'
import { test, expect, createWardrobeItem, createOutfit } from './support/fixture'

for (const width of [390, 1440]) {
  test(`${width}px: 착용 기록 아래 상세 정보와 삭제 메뉴를 펼친다`, async ({ page, mockApi }, testInfo) => {
    const height = width === 390 ? 844 : 900
    await page.setViewportSize({ width, height })
    const photoUrl = 'https://closet-test.invalid/detail-shirt.png'
    await page.route(photoUrl, (route) => route.fulfill({
      contentType: 'image/png',
      body: readFileSync('tests/support/mock-shirt.png'),
    }))
    mockApi.wardrobeItems = [
      createWardrobeItem({
        name: '네이비 옥스퍼드 셔츠', brandName: '테스트 브랜드',
        colorDetailName: '딥 네이비', seasons: ['spring', 'autumn'],
        storageLocation: '안방 옷장', tags: ['출근', '데일리'],
        wearCount: 8, lastWornAt: '2026-11-28',
        sizeLabel: 'M', chestWidthCm: 56, shoulderWidthCm: 47,
        displayImageAsset: { deliveryUrl: photoUrl },
      }),
      mockApi.wardrobeItems[1],
    ]
    mockApi.outfits = [createOutfit({ name: '데일리 코디' }), createOutfit({ id: 'outfit-2', name: '출근 코디' }), createOutfit({ id: 'outfit-3', name: '주말 코디' })]

    await page.goto('/closet/item-1')
    const detail = page.getByRole('dialog', { name: '네이비 옥스퍼드 셔츠 상세' })
    const toggle = detail.getByRole('button', { name: '상세 정보', exact: true })
    const more = detail.getByRole('button', { name: '더보기', exact: true })
    await expect(detail.getByRole('heading', { name: '네이비 옥스퍼드 셔츠' })).toBeVisible()
    await expect(detail.getByText('8회', { exact: true })).toBeVisible()
    await expect(detail.getByRole('button', { name: '데일리 코디 코디 상세 보기' })).toBeVisible()
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    const outfitRegion = detail.getByRole('region', { name: '이 아이템이 포함된 코디' })
    const footerAction = detail.getByRole('button', { name: '이 옷으로 코디 추천' })
    await expect(toggle).toBeInViewport({ ratio: 1 })
    const toggleBox = (await toggle.boundingBox())!
    const footerBox = (await footerAction.boundingBox())!
    expect(toggleBox.y + toggleBox.height).toBeLessThanOrEqual(footerBox.y)
    const initialOutfitY = (await outfitRegion.boundingBox())!.y
    if (width === 390) expect(toggleBox.y + toggleBox.height).toBeLessThan(initialOutfitY)
    await expect(detail.getByText('안방 옷장')).toBeHidden()
    await expect(detail.getByRole('button', { name: '옷장에서 삭제', exact: true })).toHaveCount(0)
    await expect(detail.getByRole('button', { name: '이 옷으로 코디 추천' })).toBeInViewport()
    await expect(detail.getByRole('button', { name: '직접 코디 맞추기' })).toBeInViewport()
    await expect.poll(() => detail.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath(`detail-${width}.png`), animations: 'disabled' })

    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    if (width === 390) await expect.poll(async () => (await outfitRegion.boundingBox())!.y).toBeGreaterThan(initialOutfitY)
    await expect(detail.getByText('안방 옷장')).toBeVisible()
    await expect(detail.getByText('56 cm')).toBeVisible()
    await expect(detail.getByText('#24364A')).toBeVisible()
    await expect(detail.getByRole('button', { name: '#출근', exact: true })).toBeVisible()
    await detail.getByText('안방 옷장').scrollIntoViewIfNeeded()
    await page.screenshot({ path: testInfo.outputPath(`detail-expanded-${width}.png`), animations: 'disabled' })
    const rgb = detail.getByRole('button', { name: 'RGB 값' })
    await expect(rgb).toHaveAttribute('aria-expanded', 'false')
    await rgb.click()
    await expect(detail.getByText('36, 54, 74')).toBeVisible()
    await rgb.click()
    await expect(rgb).toHaveAttribute('aria-expanded', 'false')
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { value: {
        writeText: async (text: string) => { document.body.dataset.copied = text },
      } })
    })
    await detail.getByRole('button', { name: '#24364A 복사' }).click()
    await expect(page.locator('body')).toHaveAttribute('data-copied', '#24364A')
    await detail.getByRole('button', { name: '#출근', exact: true }).scrollIntoViewIfNeeded()
    await expect(detail.getByRole('button', { name: '직접 코디 맞추기' })).toBeInViewport()
    await page.screenshot({ path: testInfo.outputPath(`detail-expanded-bottom-${width}.png`), animations: 'disabled' })
    await toggle.click()
    await expect(detail.getByText('안방 옷장')).toBeHidden()
    await more.click()
    await expect(detail.getByRole('button', { name: '옷장에서 삭제', exact: true })).toBeVisible()
    await more.press('Escape')
    await expect(more).toHaveAttribute('aria-expanded', 'false')
    await expect(detail).toBeVisible()
    await more.click()
    await detail.getByRole('button', { name: '옷장에서 삭제', exact: true }).click()
    const confirm = page.getByRole('alertdialog', { name: '옷장에서 삭제할까요?' })
    await expect(confirm).toBeVisible()
    await expect(confirm.getByRole('button', { name: '옷장에서 삭제' })).toBeVisible()
    expect(mockApi.wardrobeItems).toHaveLength(2)
  })
}


for (const width of [390, 1440]) {
  test(`${width}px: 옷장 아이템에서 시작해도 일간과 같은 코디 만들기 스튜디오를 사용한다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    mockApi.outfits = []
    await page.goto('/closet/item-1')
    await page.getByRole('button', { name: '직접 코디 맞추기', exact: true }).click()
    const composer = page.getByRole('dialog', { name: '코디 맞춰보기' })
    await expect(composer.locator('.outfit-styling-layout--studio')).toBeVisible()
    await expect(composer.getByRole('button', { name: /테스트 셔츠.*상의.*아이템 바꾸기/ })).toBeVisible()
    if (width === 390) {
      const quick = composer.getByRole('region', { name: '옷장 빠른 선택' })
      await expect(composer.getByText('선택한 아이템 1개', { exact: true })).toBeVisible()
      await expect(quick).not.toContainText(/개 담김|MY CLOSET/)
      await expect(quick.getByRole('button', { name: '테스트 바지 빠르게 담기' })).toBeVisible()
    }
    await page.screenshot({ path: testInfo.outputPath(`closet-composer-${width}.png`), animations: 'disabled' })
    await composer.getByRole('button', { name: '하의 아이템 고르기' }).click()
    await page.getByRole('button', { name: '옷장 펼치기', exact: true }).click()
    await expect(page.getByRole('button', { name: '테스트 바지 코디에 추가' })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath(`closet-composer-expanded-${width}.png`), animations: 'disabled' })
    await page.getByRole('button', { name: '테스트 바지 코디에 추가' }).click()
    await composer.getByRole('button', { name: '코디 저장하기' }).click()
    const save = page.getByRole('dialog', { name: '이 코디를 저장할까요?' })
    await save.getByRole('textbox', { name: '코디 이름' }).fill('옷장에서 시작한 코디')
    await save.getByRole('button', { name: '캐주얼', exact: true }).click()
    await save.getByRole('button', { name: '코디북에 저장' }).click()
    await expect.poll(() => mockApi.outfits[0]?.items.map(item => item.wardrobeItemId)).toEqual(['item-1', 'item-2'])
    expect(mockApi.operations).not.toContain('SetPlannerEntry')
  })
}


for (const width of [375, 390, 1440]) {
  test(`${width}px: 중복 선택 태그 없이 보드의 각 옷을 직접 빼고 하단에 두 버튼만 표시한다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize({ width, height: width === 375 ? 667 : width === 390 ? 844 : 900 })
    mockApi.outfits = []
    mockApi.wardrobeItems.push(
      createWardrobeItem({ id: 'inner', name: '흰 이너' }),
      ...Array.from({ length: 4 }, (_, index) => createWardrobeItem({ id: `acc-${index}`, name: `액세서리 ${index + 1}`, category: 'accessory', subcategory: '목걸이' })),
    )
    await page.goto('/lookbook/new?items=item-1,item-2,inner,acc-0,acc-1,acc-2,acc-3&baseLayers=inner')
    const composer = page.getByRole('dialog', { name: '코디 맞춰보기' })
    const board = composer.getByRole('region', { name: '편집 중인 코디' })
    await expect(board.getByRole('button', { name: '테스트 셔츠 코디에서 빼기' })).toBeVisible()
    await expect(board.getByRole('button', { name: /액세서리 [1-4] 코디에서 빼기/ })).toHaveCount(4)
    await expect(board.locator('.composer-look-canvas__selected-chip')).toHaveCount(0)
    const footer = composer.locator('footer.outfit-composer__footer')
    await expect(footer.getByRole('button', { name: 'AI 룩북 만들기' })).toHaveAttribute('aria-description', '남은 AI 사용권 5/5')
    await expect(footer.getByRole('button', { name: 'AI 사용권 안내' })).toHaveCount(0)
    await expect(footer.getByRole('button')).toHaveCount(2)
    expect((await footer.boundingBox())!.height).toBeLessThanOrEqual(80)
    await page.screenshot({ path: testInfo.outputPath(`compact-composer-${width}.png`), animations: 'disabled' })
    await board.getByRole('button', { name: '액세서리 2 코디에서 빼기' }).click()
    await expect(board.getByRole('button', { name: '액세서리 2 코디에서 빼기' })).toHaveCount(0)
    await expect(board.getByRole('button', { name: /액세서리 [134] 코디에서 빼기/ })).toHaveCount(3)
    await board.getByRole('button', { name: '받쳐 입는 옷 1개' }).click()
    const innerPicker = page.getByRole('dialog', { name: '받쳐 입는 옷 선택' })
    await innerPicker.getByRole('button', { name: '흰 이너 선택 해제' }).click()
    await innerPicker.getByRole('button', { name: '선택 없이 완료' }).click()
    await expect(board.getByRole('button', { name: '받쳐 입는 옷 추가' })).toBeVisible()
    await board.getByRole('button', { name: '테스트 바지 코디에서 빼기' }).click()
    await expect(board.getByRole('button', { name: '하의 아이템 고르기' })).toBeVisible()
    await expect(composer.getByRole('button', { name: '코디 저장하기' })).toBeDisabled()
    expect(mockApi.operations).not.toContain('CreateOutfit')
  })
}

test('긴 옷 이름만 두 줄로 펼치고 상세 정보는 아래로 열고 닫는다', async ({ page, mockApi }, testInfo) => {
  const name = '오버사이즈 코튼 스트라이프 옥스퍼드 버튼다운 셔츠'
  mockApi.wardrobeItems = [createWardrobeItem({ name, storageLocation: '안방 옷장' })]
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/closet/item-1')
  const title = page.getByRole('heading', { name }).getByRole('button')
  await expect(title).toHaveAttribute('aria-expanded', 'false')
  const row = (await title.boundingBox())!.height
  const toggle = page.getByRole('button', { name: '상세 정보', exact: true })
  const top = (await toggle.boundingBox())!.y
  await page.screenshot({ path: testInfo.outputPath('folded.png'), animations: 'disabled' })
  await title.click()
  await expect.poll(async () => (await title.boundingBox())!.height).toBeCloseTo(row * 2)
  expect((await toggle.boundingBox())!.y).toBeCloseTo(top + row)
  await toggle.click()
  const panel = page.locator('[id="' + await toggle.getAttribute('aria-controls') + '"]')
  await expect(panel).toHaveCSS('opacity', '1')
  await page.screenshot({ path: testInfo.outputPath('opened.png'), animations: 'disabled' })
  await toggle.click()
  await expect(panel).toHaveCSS('height', '0px')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await title.click()
  await expect(title).toHaveCSS('height', row + 'px')
  await expect(panel).toHaveCSS('transition-property', 'none')
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(page.getByRole('heading', { name })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('wide.png'), animations: 'disabled' })
})

test('옷 수정에서 저장된 소재와 사이즈를 확인하고 계절과 함께 변경한다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  mockApi.wardrobeItems = [createWardrobeItem({
    sizeLabel: 'EU 48', chestWidthCm: 54, fashionAttributes: { material: 'cotton', warmth: 'light' },
    displayImageAsset: { deliveryUrl: 'https://closet-test.invalid/edit.png' },
  })]
  await page.route('https://closet-test.invalid/edit.png', (route) => route.fulfill({
    contentType: 'image/png', body: readFileSync('tests/support/mock-shirt.png'),
  }))
  await page.goto('/closet/item-1')
  const summary = page.getByRole('button', { name: '상세 정보', exact: true })
  await expect(summary).toContainText('EU 48 · 면')
  await page.getByRole('button', { name: '옷 정보 수정' }).click()
  const edit = page.getByRole('dialog', { name: '옷 정보 수정' })
  await expect(edit.getByRole('button', { name: '소재 면' })).toBeInViewport()
  await edit.evaluate(async el => { await Promise.all(el.getAnimations().map(animation => animation.finished)) })
  await page.keyboard.press('Shift+Tab')
  await expect(edit.getByRole('button', { name: '변경사항 저장' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(edit.getByRole('button', { name: '정보 수정 닫기' })).toBeFocused()
  await page.screenshot({ path: testInfo.outputPath('edit.png'), animations: 'disabled' })
  await edit.getByRole('button', { name: '소재 면' }).click()
  const material = page.getByRole('dialog', { name: '소재 선택' })
  await expect(material.getByText(/저장된 값/)).toBeVisible()
  await material.getByRole('button', { name: '리넨' }).click()
  const size = edit.getByRole('button', { name: /사이즈 정보/ })
  await size.click()
  const sheet = page.getByRole('dialog', { name: '사이즈 정보' })
  await sheet.getByLabel('표기 사이즈').fill('00')
  await page.keyboard.press('Escape')
  await expect(size).toContainText('EU 48')
  await size.click()
  await sheet.getByLabel('표기 사이즈').fill('0')
  await sheet.getByRole('button', { name: '사이즈 적용' }).click()
  await edit.getByRole('button', { name: '여름', exact: true }).click()
  expect(mockApi.operations).not.toContain('UpdateWardrobeItem')
  await edit.getByRole('button', { name: '변경사항 저장' }).click()
  await expect(edit).toHaveCount(0)
  await expect(summary).toContainText('0 · 리넨')
  expect(mockApi.wardrobeItems[0]).toMatchObject({
    seasons: ['spring', 'summer'], sizeLabel: '0', chestWidthCm: 54, fashionAttributes: { material: 'linen', warmth: 'light' },
  })
})

test('옷 상세에서 연 코디 편집은 Escape로 초안을 바로 버리지 않는다', async ({ page, mockApi }) => {
  await page.goto('/closet/item-1')
  await page.getByRole('button', { name: '기본 코디 코디 상세 보기' }).click()
  const detail = page.getByRole('dialog', { name: '기본 코디 코디 상세', exact: true })
  await detail.getByRole('button', { name: '코디 수정', exact: true }).click()
  await detail.getByRole('button', { name: '테스트 바지 코디에서 빼기', exact: true }).click()
  const leave = page.getByRole('alertdialog', { name: '수정을 그만둘까요?' })
  await page.keyboard.press('Escape')
  await expect(leave).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(leave).toHaveCount(0)
  await expect(detail.getByRole('button', { name: '하의 아이템 고르기', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await leave.getByRole('button', { name: '변경 취소' }).click()
  await expect(detail.getByRole('button', { name: '코디 수정', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(detail).toHaveCount(0)
  await expect(page.getByRole('region', { name: '이 아이템이 포함된 코디' })).toBeVisible()
  expect(mockApi.operations).not.toContain('UpdateOutfit')
})
