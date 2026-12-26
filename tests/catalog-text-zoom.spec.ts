import { expect, test } from './support/fixture'

for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}px: 글자 200%에서도 옷 정보와 코디 작성 동작이 가려지지 않는다`, async ({ page, mockApi }, testInfo) => {
    void mockApi
    await page.setViewportSize(viewport)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/closet')
    await page.addStyleTag({ content: 'html { font-size: 200% !important }' })
    await expect(page.getByRole('button', { name: 'AI 코디 추천', exact: true })).toBeInViewport({ ratio: 1 })
    const name = page.getByText('테스트 바지', { exact: true })
    await name.scrollIntoViewIfNeeded()
    await expect(name).toBeInViewport({ ratio: 1 })
    const rediscovery = page.getByRole('button', { name: '잊고 있던 옷 확인하기' })
    const catalog = await page.locator('.catalog-scroll-region').boundingBox()
    const trigger = await rediscovery.boundingBox()
    expect(trigger!.y + trigger!.height).toBeLessThanOrEqual(catalog!.y)
    await page.screenshot({ path: testInfo.outputPath('closet-zoom.png') })

    await page.goto('/lookbook/new')
    await page.addStyleTag({ content: 'html { font-size: 200% !important }' })
    const composer = page.getByRole('dialog', { name: '코디 맞춰보기' })
    for (const label of ['새 코디 만들기', '선택한 아이템 0개', 'AI 룩북 만들기', '코디 저장하기']) {
      const text = composer.getByText(label, { exact: true })
      await expect(text).toBeInViewport({ ratio: 1 })
      expect(await text.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
    }
    await page.screenshot({ path: testInfo.outputPath('composer-zoom.png') })
    await composer.getByRole('button', { name: '테스트 셔츠 빠르게 담기' }).click()
    await expect(composer.getByText('선택한 아이템 1개')).toBeVisible()
  })
}

test('작은 화면에서 빠르게 담을 옷 이름까지 저장 버튼 위에 보인다', async ({ page, mockApi }) => {
  void mockApi
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/lookbook/new')
  const item = page.getByRole('button', { name: '테스트 바지 빠르게 담기' })
  await expect(item).toBeInViewport({ ratio: 1 })
  const save = page.getByRole('button', { name: '코디 저장하기', exact: true })
  const box = await item.boundingBox()
  expect(box!.y + box!.height).toBeLessThanOrEqual((await save.boundingBox())!.y)
})
