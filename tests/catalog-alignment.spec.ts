import { readFileSync } from 'node:fs'
import { createOutfit, createWardrobeItem, expect, test } from './support/fixture'

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`${viewport.width}px: 옷장과 코디북의 첫 사진 위치가 탭 이동 후에도 일치한다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const imageUrl = `data:image/png;base64,${readFileSync('tests/support/mock-shirt.png').toString('base64')}`
    mockApi.wardrobeItems = Array.from({ length: 6 }, (_, i) => createWardrobeItem({
      id: `item-${i}`, name: `옷 ${i}`, displayImageAsset: { deliveryUrl: imageUrl },
    }))
    mockApi.outfits = mockApi.wardrobeItems.map((item, i) => createOutfit({
      id: `outfit-${i}`, name: `코디 ${i}`,
      items: [{ wardrobeItemId: item.id, layerOrder: 0 }],
      generations: [{ status: 'completed', imageAsset: { deliveryUrl: imageUrl } }],
    }))
    await page.goto('/closet')
    const measure = async (route: 'closet' | 'lookbook') => {
      const photo = page.locator(route === 'closet' ? '.closet-masonry-grid .collection-photo' : '.lookbook-archive-grid .lookbook-cover-visual').first()
      await expect(photo).toBeVisible()
      await expect(photo.locator('img')).toBeVisible()
      const box = (await photo.boundingBox())!
      const rows = await page.evaluate(() => Object.fromEntries(
        ['.season-filter-rail', '.closet-filter-row', '.lookbook-archive-facets', '.closet-results-toolbar', '.lookbook-archive-toolbar', '.catalog-scroll-region', '.wardrobe-cabinet', '.wardrobe-cabinet-contents'].flatMap(selector => {
          const el = document.querySelector(selector)
          if (!el) return []
          const { x, y, width, height } = el.getBoundingClientRect()
          return [[selector, { x, y, width, height }]]
        }),
      ))
      console.log(route, { photo: box, rows })
      await page.screenshot({ path: testInfo.outputPath(`${route}.png`), animations: 'disabled' })
      return box
    }
    const closet = await measure('closet')
    await page.locator('a[href="/lookbook"]:visible').first().click()
    const lookbook = await measure('lookbook')
    await page.locator('a[href="/closet"]:visible').first().click()
    const returned = await measure('closet')
    expect(Math.abs(closet.y - lookbook.y)).toBeLessThanOrEqual(1)
    expect(Math.abs(closet.x - lookbook.x)).toBeLessThanOrEqual(1)
    expect(Math.abs(closet.y - returned.y)).toBeLessThanOrEqual(1)
  })
}
