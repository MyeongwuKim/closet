import { readFileSync } from 'node:fs'
import { createOutfit, createWardrobeItem, test, expect } from './support/fixture'

const base = 'https://imagedelivery.net/test-account'
const photo = readFileSync('tests/support/mock-shirt.png')

for (const path of ['/closet', '/lookbook', '/lookbook?view=items']) {
  test(`${path}: 목록 썸네일은 화면 근처에서만 요청하고 로딩 공간을 유지한다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 })
    mockApi.wardrobeItems = Array.from({ length: 20 }, (_, i) => createWardrobeItem({
      id: `item-${i}`, name: `옷 ${i}`, displayImageAsset: { deliveryUrl: `${base}/item-${i}/public` },
    }))
    mockApi.outfits = mockApi.wardrobeItems.map((item, i) => createOutfit({
      id: `outfit-${i}`, name: `코디 ${i}`, items: [{ wardrobeItemId: item.id, layerOrder: 0 }],
      generations: [{ status: 'completed', imageAsset: { deliveryUrl: `${base}/outfit-${i}/public` } }],
    }))
    const requests: string[] = []
    let release!: () => void
    const gate = new Promise<void>(resolve => { release = resolve })
    await page.route(`${base}/**`, async route => {
      requests.push(route.request().url())
      await gate
      await route.fulfill({ contentType: 'image/png', body: photo })
    })
    try {
      await page.goto(path, { waitUntil: 'domcontentloaded' })
      const images = page.locator('.catalog-image')
      await expect(images).toHaveCount(20)
      await expect(images.first().locator('img')).toHaveAttribute('fetchpriority', 'high')
      await expect.poll(() => requests.length).toBeGreaterThan(0)
      await expect(images.last().locator('img')).toHaveCount(0)
      expect(requests.length).toBeLessThan(20)
      console.log(path, 'initial image requests:', requests.length)
      expect(requests.every(url => url.endsWith('/thumbnail'))).toBe(true)
      await expect(images.first()).toHaveAttribute('data-image-state', 'loading')
      const before = await images.first().boundingBox()
      await page.screenshot({ path: testInfo.outputPath('loading.png'), animations: 'disabled' })
      release()
      await expect(images.first()).toHaveAttribute('data-image-state', 'loaded')
      await page.screenshot({ path: testInfo.outputPath('loaded.png'), animations: 'disabled' })
      const after = await images.first().boundingBox()
      expect(after?.height).toBeCloseTo(before!.height, 0)
      expect(after?.width).toBeCloseTo(before!.width, 0)
      await images.last().scrollIntoViewIfNeeded()
      await expect(images.last()).toHaveAttribute('data-image-state', 'loaded')
    } finally {
      release()
    }
  })
}

test('썸네일 요청 실패 시 기존 공개 이미지로 복구한다', async ({ page, mockApi }) => {
  mockApi.wardrobeItems = [createWardrobeItem({ displayImageAsset: { deliveryUrl: `${base}/fallback/public` } })]
  await page.route(`${base}/**`, route => route.request().url().endsWith('/thumbnail')
    ? route.fulfill({ contentType: 'image/png', body: 'invalid image' })
    : route.fulfill({ contentType: 'image/png', body: photo }))
  await page.goto('/closet')
  const image = page.locator('.catalog-image')
  await expect(image).toHaveAttribute('data-image-state', 'loaded')
  await expect(image.locator('img')).toHaveAttribute('src', `${base}/fallback/public`)
})

test('옷 빠른 보기에서 다음 사진을 미리 요청하고 로딩 중에는 이전 사진을 숨긴다', async ({ page, mockApi }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  mockApi.wardrobeItems = ['재킷', '니트'].map((name, i) => createWardrobeItem({
    id: String(i), name, displayImageAsset: { deliveryUrl: `${base}/focus-${i}/public` },
  }))
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  const nextUrl = `${base}/focus-1/public`
  await page.route(`${base}/**`, async route => {
    if (route.request().url() === nextUrl) await gate
    await route.fulfill({ contentType: 'image/png', body: photo })
  })
  try {
    await page.goto('/closet')
    const preload = page.waitForRequest(nextUrl)
    await page.locator('.closet-gallery-card').first().getByRole('button', { name: /옷 상세 보기/ }).click()
    const dialog = page.getByRole('dialog', { name: '옷 빠른 보기' })
    const image = dialog.locator('.catalog-image')
    await expect(image).toHaveAttribute('data-image-state', 'loaded')
    const previous = await image.locator('img').elementHandle()
    await preload
    await dialog.getByRole('button', { name: '다음 옷' }).click()
    await expect(dialog.getByRole('heading')).toHaveText('니트')
    await expect(image).toHaveAttribute('data-image-state', 'loading')
    expect(await previous!.evaluate(node => node.isConnected)).toBe(false)
    await expect(image.locator('img')).toHaveCSS('opacity', '0')
    await dialog.screenshot({ path: testInfo.outputPath('pending.png') })
    release()
    await expect(image).toHaveAttribute('data-image-state', 'loaded')
    await expect(image.locator('img')).toHaveAttribute('src', nextUrl)
    await dialog.screenshot({ path: testInfo.outputPath('ready.png') })
  } finally {
    release()
  }
})
