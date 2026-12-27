import { createOutfit, createWardrobeItem, expect, test } from './support/fixture'

const monday = '2026-11-02'
const cutout = (color: string) => `data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="100" height="140"%3E%3Cpath d="M20 0H80L100 35L82 50L73 35V140H27V35L18 50L0 35Z" fill="${color}"/%3E%3C/svg%3E`
const coatImage = cutout('seagreen')
const savedImage = cutout('navy')

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`${viewport.width}px: 삭제한 옷을 코디북에 남기고 교체해도 과거 플래너는 보존한다`, async ({ page, mockApi }, testInfo) => {
    // 한 시나리오에서 여러 화면을 새로 열어 저장 전후의 기록을 비교한다.
    test.setTimeout(60_000)
    await page.setViewportSize(viewport)
    await page.clock.setFixedTime(new Date('2026-11-05T03:00:00Z'))
    mockApi.wardrobeItems = [
      createWardrobeItem({ id: 'a', name: 'A 셔츠', displayImageAsset: { deliveryUrl: cutout('tan') } }),
      createWardrobeItem({ id: 'b', name: 'B 코트', category: 'outer', displayImageAsset: { deliveryUrl: coatImage } }),
      createWardrobeItem({ id: 'c', name: 'C 바지', category: 'bottom', displayImageAsset: { deliveryUrl: cutout('slategray') } }),
      createWardrobeItem({ id: 'd', name: 'D 재킷', category: 'outer', displayImageAsset: { deliveryUrl: cutout('sienna') } }),
    ]
    mockApi.previewImages = { 'book-image': savedImage }
    mockApi.outfits = [createOutfit({
      id: '000000000000000000000101', name: 'ABC 코디',
      items: ['b', 'a', 'c'].map((wardrobeItemId, layerOrder) => ({ wardrobeItemId, layerOrder })),
      generations: [{ status: 'completed', imageAsset: { id: 'book-image', deliveryUrl: savedImage } }],
    })]

    await page.goto(`/plan?view=week&date=${monday}`)
    await page.getByRole('button', { name: '일주일 코디 설정' }).click()
    const editor = page.getByRole('dialog', { name: '주간 코디 편집' })
    await editor.getByLabel('설정할 요일').getByRole('button').nth(0).click()
    await editor.getByRole('button', { name: 'ABC 코디 담기', exact: true }).click()
    await editor.getByRole('button', { name: '변경사항 저장', exact: true }).click()
    await expect.poll(() => mockApi.plannerEntries[0]?.outfit?.plannerOnly).toBe(true)
    await editor.getByRole('button', { name: '주간 옷 설정 닫기' }).click()
    await page.goto(`/plan/${monday}`)
    await page.getByRole('button', { name: '입었어요', exact: true }).click()
    await page.getByRole('dialog', { name: '입었을 때 어땠나요?' }).getByRole('button', { name: '추웠어요', exact: true }).click()
    await page.getByRole('dialog', { name: '몇 도에 입었나요?' }).getByRole('button', { name: '저장', exact: true }).click()
    await expect.poll(() => mockApi.plannerEntries[0]?.wearFeeling).toBe('cold')
    mockApi.plannerEntries[0].wearTemperatureC = 17
    const originalRecord = structuredClone(mockApi.plannerEntries[0])

    await page.goto('/closet')
    await page.getByRole('button', { name: 'B 코트 옷 상세 보기' }).click()
    await page.getByRole('dialog', { name: '옷 빠른 보기' }).getByRole('button', { name: '상세 보기', exact: true }).click()
    await page.getByRole('button', { name: '더보기', exact: true }).click()
    await page.getByRole('button', { name: '옷장에서 삭제', exact: true }).click()
    await page.getByRole('alertdialog', { name: '옷장에서 삭제할까요?' }).getByRole('button', { name: '옷장에서 삭제', exact: true }).click()
    await expect(page).toHaveURL('/closet')
    await expect(page.getByRole('button', { name: 'B 코트 옷 상세 보기' })).toHaveCount(0)

    await page.goto('/lookbook?view=items')
    const card = page.getByRole('button', { name: /^ABC 코디 코디 상세 보기(?:, 삭제된 옷 포함)?$/ })
    await expect(card.getByRole('img', { name: 'B 코트', exact: true })).toHaveAttribute('src', coatImage)
    await expect(card.getByText('삭제된 옷', { exact: true })).toBeVisible()
    await expect(card.getByText('3벌', { exact: true })).toBeVisible()
    await expect(card.getByText('17℃에 입었어요', { exact: true })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath(`lookbook-archived-items-${viewport.width}.png`), animations: 'disabled' })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.reload()
    await expect(card.getByRole('img', { name: 'B 코트', exact: true })).toHaveAttribute('src', coatImage)
    await expect(card.getByText('삭제된 옷', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: '코디북 필터', exact: true }).click()
    await page.getByRole('switch', { name: 'AI 룩북으로 보기' }).click()
    await page.getByRole('button', { name: '코디 보기', exact: true }).click()
    await expect(card.getByRole('img', { name: 'ABC 코디 AI 룩북 이미지', exact: true })).toHaveAttribute('src', savedImage)
    await expect(card.getByText('삭제된 옷 포함', { exact: true })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath(`lookbook-archived-ai-${viewport.width}.png`), animations: 'disabled' })
    await card.click()
    const detail = page.getByRole('dialog', { name: 'ABC 코디 코디 상세', exact: true })
    await expect(detail.getByRole('img', { name: 'B 코트', exact: true })).toHaveAttribute('src', coatImage)
    await expect(detail.getByText('삭제된 옷', { exact: true })).toBeVisible()
    await expect(detail.getByText('17℃에 입었어요', { exact: true })).toBeVisible()
    await expect(detail.getByRole('button', { name: '변경사항 저장', exact: true })).toHaveCount(0)
    await page.screenshot({ path: testInfo.outputPath(`lookbook-archived-detail-${viewport.width}.png`), animations: 'disabled' })
    await detail.getByRole('button', { name: 'AI 룩북 보기', exact: true }).click()
    const imageDialog = page.getByRole('dialog', { name: 'AI 룩북', exact: true })
    await expect(imageDialog.getByRole('img')).toHaveAttribute('src', savedImage)
    await expect(imageDialog.getByRole('button', { name: /다시|재생성/ })).toHaveCount(0)
    await imageDialog.getByRole('button', { name: '저장된 AI 룩북 닫기', exact: true }).click()

    await page.reload()
    await expect(card.getByText('삭제된 옷 포함', { exact: true })).toBeVisible()
    await card.click()
    await expect(detail.getByRole('img', { name: 'B 코트', exact: true })).toHaveAttribute('src', coatImage)
    await detail.getByRole('button', { name: '코디 수정', exact: true }).click()
    await detail.getByRole('button', { name: /아우터 아이템 바꾸기/ }).click()
    await page.getByRole('button', { name: '옷장 펼치기', exact: true }).click()
    const picker = page.getByRole('dialog', { name: '아우터 옷 선택' })
    await expect(picker.getByRole('button', { name: /B 코트/ })).toHaveCount(0)
    await picker.getByRole('button', { name: /D 재킷/ }).click()
    await expect(picker).toHaveCount(0)
    await expect(detail.getByText('삭제된 옷', { exact: true })).toHaveCount(0)
    await expect(detail.getByRole('button', { name: '변경사항 저장', exact: true })).toBeEnabled()
    await detail.getByRole('button', { name: '변경사항 저장', exact: true }).click()
    await page.getByRole('alertdialog', { name: '어떻게 저장할까요?' }).getByRole('button', { name: '기존 코디에 반영', exact: true }).click()
    await expect.poll(() => mockApi.outfits[0].items.map((item) => item.wardrobeItemId).sort()).toEqual(['a', 'c', 'd'])
    expect(mockApi.outfits[0].generations).toEqual([])
    await detail.getByRole('button', { name: '코디북으로 돌아가기', exact: true }).click()
    await expect(card.getByRole('img', { name: 'D 재킷', exact: true })).toBeVisible()
    await expect(card.getByRole('img', { name: 'B 코트', exact: true })).toHaveCount(0)
    await expect(card.getByText('삭제된 옷', { exact: true })).toHaveCount(0)
    await expect(card.getByText('삭제된 옷 포함', { exact: true })).toHaveCount(0)
    await expect(card.getByText('착용 0회', { exact: true })).toBeVisible()
    await page.reload()
    await expect(card.getByRole('img', { name: 'D 재킷', exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

    expect(mockApi.plannerEntries[0]).toEqual(originalRecord)
    await page.goto(`/plan/${monday}`)
    await expect(page.getByRole('img', { name: 'B 코트', exact: true })).toHaveAttribute('src', coatImage)
    await expect(page.getByText('삭제된 옷', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: '착용 취소', exact: true })).toBeVisible()
    await expect(page.getByRole('radio', { name: '추웠어요', exact: true })).toHaveAttribute('aria-checked', 'true')
    await page.getByRole('button', { name: 'AI 룩북 보기', exact: true }).click()
    await expect(page.getByRole('dialog', { name: 'AI 룩북', exact: true }).getByRole('img')).toHaveAttribute('src', savedImage)
    expect(mockApi.plannerEntries[0]).toEqual(originalRecord)
    expect(mockApi.operations.filter((operation) => operation === 'UpdateOutfit')).toHaveLength(1)
    expect(mockApi.operations).not.toContain('GenerateOutfitPreview')
    await page.goto('/closet')
    await expect(page.getByRole('button', { name: 'B 코트 옷 상세 보기' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'D 재킷 옷 상세 보기' })).toBeVisible()
  })
}
