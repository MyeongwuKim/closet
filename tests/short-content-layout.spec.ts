import { readFileSync } from 'node:fs'
import { createWardrobeItem, expect, test } from './support/fixture'

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`${viewport.width}px: 기록이 짧은 시트는 콘텐츠에 맞추고 재발견은 화면 높이를 활용한다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize(viewport)
    const imageUrl = `data:image/png;base64,${readFileSync('tests/support/mock-shirt.png').toString('base64')}`
    mockApi.wardrobeItems = [
      createWardrobeItem({ name: '네이비 셔츠', displayImageAsset: { deliveryUrl: imageUrl } }),
      createWardrobeItem({ id: 'item-2', name: '슬랙스', category: 'bottom' }),
    ]
    mockApi.rediscoveryItems = [{ item: mockApi.wardrobeItems[0], reason: 'no_wear_record', daysSinceLastWorn: null }]
    await page.goto('/plan')
    await page.evaluate(async (items) => {
      const modulePath = '/src/features/plan/utils/todayRecommendationHistory.ts'
      const history = await import(modulePath)
      const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date())
      history.storeTodayRecommendation('e2e-user', date, 'spring', null, 0, {
        date, season: 'spring', ready: true, headline: '네이비 셔츠 데일리 코디', summary: '일상에 잘 어울려요.',
        style: null, items, reasons: [], profileSummary: [], source: 'fallback', model: null, weather: null,
      }, undefined, 'auto')
    }, mockApi.wardrobeItems)
    await page.getByRole('button', { name: 'AI 코디 추천 기록 열기' }).click()
    const history = page.getByRole('dialog', { name: '추천 기록' })
    const card = history.getByRole('button', { name: /네이비 셔츠 데일리 코디 추천 설명 열기/ })
    await expect(card).toBeVisible()
    await expect.poll(async () => {
      const sheet = (await history.boundingBox())!
      const item = (await card.boundingBox())!
      return sheet.y + sheet.height - item.y - item.height
    }).toBeLessThan(50)
    await page.screenshot({ path: testInfo.outputPath('recommendation-history.png'), animations: 'disabled' })
    await page.getByRole('button', { name: '추천 기록 닫기' }).click()

    await page.getByRole('button', { name: '기온별 착용 코디 보기' }).click()
    const wear = page.getByRole('dialog', { name: '기온별 착용 코디' })
    await expect(wear.getByText('아직 착용 기록이 없어요.')).toBeVisible()
    await expect.poll(async () => (await wear.boundingBox())!.height).toBeLessThan(viewport.height * 0.5)
    await expect(wear.getByRole('link', { name: '전체 착용 기록 보기' })).toBeInViewport({ ratio: 1 })
    await page.screenshot({ path: testInfo.outputPath('wear-history-empty.png'), animations: 'disabled' })

    await page.goto('/closet/rediscovery')
    const rediscovery = page.getByRole('dialog', { name: '잊고 있던 옷', exact: true })
    const photo = rediscovery.getByRole('button', { name: '네이비 셔츠 다시 보기' })
    await expect(photo).toBeVisible()
    await expect.poll(async () => (await photo.boundingBox())!.height).toBeGreaterThan(viewport.height * 0.4)
    await expect(rediscovery.getByRole('button', { name: '네이비 셔츠 코디 추천' })).toBeInViewport({ ratio: 1 })
    await expect(rediscovery.getByRole('link', { name: '잊고 있던 옷 알림 설정' })).toBeInViewport({ ratio: 1 })
    await page.screenshot({ path: testInfo.outputPath('rediscovery.png'), animations: 'disabled' })
  })
}
