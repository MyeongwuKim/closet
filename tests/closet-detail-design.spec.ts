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
