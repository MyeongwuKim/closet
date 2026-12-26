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
    if (width === 390) expect((await outfitRegion.boundingBox())!.y).toBeGreaterThan(initialOutfitY)
    await expect(detail.getByText('안방 옷장')).toBeVisible()
    await expect(detail.getByText('56 cm')).toBeVisible()
    await expect(detail.getByText('#24364A')).toBeVisible()
    await expect(detail.getByRole('button', { name: '#출근', exact: true })).toBeVisible()
    await detail.getByText('안방 옷장').scrollIntoViewIfNeeded()
    await page.screenshot({ path: testInfo.outputPath(`detail-expanded-${width}.png`), animations: 'disabled' })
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
    await expect(composer.getByRole('button', { name: '테스트 바지 코디에 추가' })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath(`closet-composer-expanded-${width}.png`), animations: 'disabled' })
    await composer.getByRole('button', { name: '테스트 바지 코디에 추가' }).click()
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
