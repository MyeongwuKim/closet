import { createWardrobeItem, expect, test } from './support/fixture'

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`${viewport.width}px: 계절을 즉시 적용하고 기존 카드만 새 칸으로 이동한다`, async ({ page, mockApi }) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    mockApi.wardrobeItems = [
      createWardrobeItem({ id: 'summer', name: '여름 옷', seasons: ['summer'], category: 'outer' }),
      createWardrobeItem({ id: 'winter-knit', name: '겨울 니트', seasons: ['winter'], category: 'top' }),
      createWardrobeItem({ id: 'winter-pants', name: '겨울 바지', seasons: ['autumn', 'winter'], category: 'bottom' }),
      createWardrobeItem({ id: 'autumn', name: '가을 신발', seasons: ['autumn'], category: 'shoes' }),
    ]
    let release!: () => void
    const gate = new Promise<void>((resolve) => { release = resolve })
    await page.route('**/graphql', async (route) => {
      const { query, variables } = route.request().postDataJSON()
      if (query.includes('query WardrobePage(') && variables.input.season === 'winter') await gate
      await route.fallback()
    })
    try {
      await page.goto('/closet')
      const tabs = page.getByRole('radiogroup', { name: '계절 필터' })
      const knit = page.locator('[data-wardrobe-id="winter-knit"]')
      await expect(knit).toBeVisible()
      await page.locator('.closet-masonry-grid').evaluate(async (grid) => {
        await Promise.all(grid.getAnimations({ subtree: true }).map((animation) => animation.finished.catch(() => undefined)))
      })
      const origin = await knit.elementHandle()
      const initialX = await knit.evaluate((card) => (card as HTMLElement).offsetLeft)
      const committedSeason = await tabs.getByRole('radio', { name: '겨울' }).evaluate((button) => {
        (button as HTMLButtonElement).click()
        return {
          season: new URLSearchParams(window.location.search).get('season'),
          particles: button.querySelector('.registration-icon-effects')?.getAnimations({ subtree: true }).length,
        }
      })
      expect(committedSeason.season).toBe('winter')
      expect(committedSeason.particles).toBeGreaterThan(0)
      await expect(tabs.getByRole('radio', { name: '겨울' })).toHaveAttribute('aria-checked', 'true')
      await expect(page.locator('.catalog-results')).toHaveAttribute('data-pending', 'true')
      await expect(page.locator('.catalog-results')).toHaveAttribute('inert', '')
      await expect(page.locator('.wardrobe-door')).toHaveCount(0)
      release()
      await expect(page.locator('.closet-masonry-grid .closet-gallery-card')).toHaveCount(2)
      // 유지된 옷은 같은 DOM 요소이며 기존 위치에서 새 열로 이동하는 키프레임을 사용한다.
      expect(await knit.evaluate((card, old) => card === old, origin)).toBe(true)
      expect(await knit.evaluate((card) => (card as HTMLElement).offsetLeft)).toBeLessThan(initialX)
      const motion = await knit.evaluate((card) => card.getAnimations().flatMap((animation) => (animation.effect as KeyframeEffect).getKeyframes()))
      expect(motion.some((frame) => Number(frame.opacity) === 1 && typeof frame.transform === 'string' && /^translate\([1-9]/.test(frame.transform)), JSON.stringify(motion)).toBe(true)
      await expect(page.locator('.catalog-results')).toHaveAttribute('data-pending', 'false')
      await tabs.getByRole('radio', { name: '전체' }).click()
      const summer = page.locator('[data-wardrobe-id="summer"]')
      await expect(summer).toBeVisible()
      const enter = await summer.evaluate((card) => card.getAnimations().flatMap((animation) => (animation.effect as KeyframeEffect).getKeyframes()))
      expect(enter.some((frame) => Number(frame.opacity) === .35), JSON.stringify(enter)).toBe(true)
    } finally {
      release()
    }
  })
}

test('빠른 계절 연속 선택과 모션 감소는 마지막 조건만 반영한다', async ({ page, mockApi }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  mockApi.wardrobeItems = [
    createWardrobeItem({ id: 'winter', name: '겨울 옷', seasons: ['winter'] }),
    createWardrobeItem({ id: 'autumn', name: '가을 옷', seasons: ['autumn'] }),
  ]
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/graphql', async (route) => {
    const { query, variables } = route.request().postDataJSON()
    if (query.includes('query WardrobePage(') && variables.input.season === 'winter') await gate
    await route.fallback()
  })
  try {
    await page.goto('/closet')
    const tabs = page.getByRole('radiogroup', { name: '계절 필터' })
    await expect(page.locator('[data-wardrobe-id="winter"]')).toBeVisible()
    await tabs.getByRole('radio', { name: '겨울' }).click()
    expect(await tabs.locator('.registration-icon-effects').evaluateAll(layers =>
      layers.flatMap(layer => layer.getAnimations({ subtree: true })).length)).toBe(0)
    await expect(page.locator('.catalog-results')).toHaveAttribute('data-pending', 'true')
    await tabs.getByRole('radio', { name: '가을' }).click()
    await expect(page.locator('[data-wardrobe-id="autumn"]')).toBeVisible()
    await expect(page.locator('[data-wardrobe-id="winter"]')).toHaveCount(0)
    release()
    await expect(page).toHaveURL(/season=autumn/)
    await expect(tabs.getByRole('radio', { name: '가을' })).toHaveAttribute('aria-checked', 'true')
    expect(await page.locator('.closet-masonry-grid').evaluate((grid) => grid.getAnimations({ subtree: true }).length)).toBe(0)
    await expect(page.locator('.wardrobe-door')).toHaveCount(0)
  } finally {
    release()
  }
})
