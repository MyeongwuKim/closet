import { expect, test } from './support/fixture'

const entries = [
  { id: '1', kind: 'REFUND', delta: 1, balance: 5, createdAt: '2026-01-02T15:10:00Z' },
  { id: '2', kind: 'PREVIEW', delta: -1, balance: 4, createdAt: '2026-01-02T15:01:00Z' },
  { id: '3', kind: 'REWARD', delta: 1, balance: 5, createdAt: '2026-01-02T14:59:00Z' },
  { id: '4', kind: 'RECOMMENDATION', delta: -1, balance: 4, createdAt: '2026-01-02T14:50:00Z' },
  { id: '5', kind: 'TEST_REFILL', delta: 2, balance: 5, createdAt: '2026-01-02T14:40:00Z' },
]

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`${viewport.width}px: 사용권 내역은 열 때만 조회하고 한국 날짜와 증감 종류로 구분한다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize(viewport)
    let reads = 0
    await page.route('**/graphql', async route => {
      if (!route.request().postDataJSON().query.includes('query AiCreditHistory')) return route.fallback()
      reads++
      await route.fulfill({ json: { data: { aiCreditHistory: entries } } })
    })
    await page.goto('/settings')
    const button = page.getByRole('button', { name: /AI 사용권/ })
    await expect(button).toBeEnabled()
    expect(reads).toBe(0)
    await button.click()
    const dialog = page.getByRole('dialog', { name: 'AI 사용권 안내' })
    const list = page.getByRole('region', { name: '사용권 내역' })
    await expect(list.getByRole('listitem')).toHaveCount(5)
    await expect(list.getByRole('heading')).toHaveText(['2026. 01. 03', '2026. 01. 02'])
    await expect(list.getByRole('listitem').nth(1)).toHaveText('AI 룩북 생성00:01-1개잔액 4개')
    await expect(list.getByText('23:59')).toBeVisible()
    expect(await list.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath('credit-history.png'), animations: 'disabled' })
    const height = (await dialog.boundingBox())!.height
    await list.getByRole('button', { name: '사용', exact: true }).click()
    await expect(list.getByRole('listitem')).toHaveCount(2)
    expect.soft((await dialog.boundingBox())!.height).toBeCloseTo(height, 0)
    await expect(list.getByText('코디 추천')).toBeVisible()
    await list.getByRole('button', { name: '충전' }).click()
    await expect(list.getByRole('listitem')).toHaveCount(2)
    await expect(list.getByText('사용권 반환')).toHaveCount(0)
    await expect(list.getByText('+2개')).toBeVisible()
    expect.soft((await dialog.boundingBox())!.height).toBeCloseTo(height, 0)
    await list.getByRole('button', { name: '전체' }).click()
    await expect(list.getByText('사용권 반환')).toBeVisible()
    await page.setViewportSize({ width: 320, height: 568 })
    await expect.soft(dialog.getByRole('button', { name: '확인', exact: true })).toBeInViewport({ ratio: 1, timeout: 1000 })
    expect.soft(await dialog.evaluate(node => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(1)
    await page.screenshot({ path: testInfo.outputPath('credit-small.png'), animations: 'disabled' })
    expect(reads).toBe(1)
    await page.keyboard.press('Escape')
    await expect(button).toBeFocused()
    expect(mockApi.operations).not.toContain('StartPreviewReward')
  })
}

test('내역 조회가 실패해도 잔액은 유지하고 내역만 다시 불러온다', async ({ page, mockApi }) => {
  let failed = false
  await page.route('**/graphql', async route => {
    if (failed || !route.request().postDataJSON().query.includes('query AiCreditHistory')) return route.fallback()
    failed = true
    await route.fulfill({ json: { data: null, errors: [{ message: '내역 조회 실패', extensions: { code: 'INTERNAL_SERVER_ERROR' } }] } })
  })
  await page.goto('/settings')
  await page.getByRole('button', { name: /AI 사용권/ }).click()
  const dialog = page.getByRole('dialog', { name: 'AI 사용권 안내' })
  await expect(dialog.getByText('5/5')).toBeVisible()
  await dialog.getByRole('button', { name: '다시 시도' }).click()
  await expect(dialog.getByText('아직 사용권 내역이 없어요.')).toBeVisible()
  expect(mockApi.operations).toContain('AiCreditHistory')
})
