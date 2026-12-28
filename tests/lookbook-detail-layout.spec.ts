import { readFileSync } from 'node:fs'
import { createOutfit, createWardrobeItem, expect, test } from './support/fixture'

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`${viewport.width}px: 코디 상세에서 옷 사진과 착용 정보를 확인하고 개별 옷을 열었다 돌아온다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize(viewport)
    const image = `data:image/png;base64,${readFileSync('tests/support/mock-shirt.png').toString('base64')}`
    mockApi.wardrobeItems = [
      createWardrobeItem({ name: '네이비 셔츠', displayImageAsset: { deliveryUrl: image } }),
      createWardrobeItem({ id: 'item-2', name: '차콜 슬랙스', category: 'bottom', colorName: '차콜', colorHex: '#343536' }),
    ]
    mockApi.outfits = [createOutfit({ id: '000000000000000000000101', name: '데일리 캐주얼 코디' })]
    await page.goto('/lookbook')
    await page.getByRole('button', { name: '데일리 캐주얼 코디 코디 상세 보기' }).click()
    const detail = page.getByRole('dialog', { name: '데일리 캐주얼 코디 코디 상세', exact: true })
    await expect(detail.getByRole('heading', { name: '데일리 캐주얼 코디' })).toBeVisible()
    const wear = detail.getByRole('region', { name: '착용 정보' })
    await expect(wear.locator('dt')).toHaveText(['착용 횟수', '최근 착용'])
    await expect(wear.locator('dd')).toHaveText(['0회', '기록 없음'])
    await expect(detail.getByRole('img', { name: '네이비 셔츠' })).toBeVisible()
    await expect(detail.getByRole('button', { name: '플래너에 담기' })).toBeInViewport({ ratio: 1 })
    await expect(detail.getByRole('button', { name: 'AI 룩북 만들기' })).toBeInViewport({ ratio: 1 })
    const records = wear.locator('summary').filter({ hasText: '착용 기록' })
    await expect(records).toBeInViewport({ ratio: 1 })
    const composition = detail.getByRole('region', { name: '코디 구성' })
    await expect(composition.getByRole('listitem')).toHaveCount(2)
    expect((await records.boundingBox())!.y).toBeLessThan((await composition.boundingBox())!.y)
    const content = detail.locator(':scope > .overflow-y-auto')
    expect(await content.evaluate(node => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(1)
    await page.screenshot({ path: testInfo.outputPath('outfit-detail.png'), animations: 'disabled' })

    const item = detail.getByRole('button', { name: '네이비 셔츠 상세정보 보기' })
    await item.click()
    const quickView = page.getByRole('dialog', { name: '네이비 셔츠', exact: true })
    await expect(quickView).toBeVisible()
    await quickView.getByRole('button', { name: '아이템 상세정보 닫기' }).click()
    await expect(quickView).toHaveCount(0)
    await expect(item).toBeFocused()

    await records.click()
    await expect(detail.getByText('아직 이 코디의 착용 기록이 없어요.')).toBeInViewport({ ratio: 1 })
    await expect(detail.getByRole('button', { name: '플래너에 담기' })).toBeInViewport({ ratio: 1 })
    const more = detail.getByRole('button', { name: '더보기' })
    await more.click()
    await expect(detail.getByRole('button', { name: '코디북에서 삭제' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(more).toHaveAttribute('aria-expanded', 'false')
    expect(await detail.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
  })
}
