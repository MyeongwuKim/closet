import { expect, test } from './support/fixture'

test.use({ seedMockSession: false })

test('구버전에서 저장한 토큰은 한 번만 전송하고 새로고침에도 웹 세션 식별자를 유지한다', async ({ page, mockApi }) => {
  void mockApi
  const requests: Record<string, string>[] = []
  await page.route('**/graphql', async route => {
    if (route.request().postDataJSON().query.includes('query Me ')) requests.push(route.request().headers())
    await route.fallback()
  })
  await page.goto('/login')
  await page.evaluate(() => localStorage.setItem('closet-test-access-token', 'legacy-test-token'))
  await page.goto('/settings/account')
  await expect(page.getByText('closet_test', { exact: true })).toBeVisible()
  const marker = await page.evaluate(() => localStorage.getItem('closet-test-access-token'))
  expect(marker).toMatch(/^web-session:/)
  expect(requests.length).toBeGreaterThanOrEqual(2)
  expect(requests[0].authorization).toBe('Bearer legacy-test-token')
  await page.reload()
  await expect(page.getByText('closet_test', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('closet-test-access-token'))).toBe(marker)
  expect(requests.every(headers => headers['x-closet-web-session'] === marker)).toBe(true)
  expect(requests.slice(1).every(headers => !headers.authorization)).toBe(true)
})

test('이전 로그아웃 요청이 늦게 완료돼도 새 로그인 식별자를 지우지 않는다', async ({ page, mockApi }) => {
  void mockApi
  await page.goto('/login')
  await page.evaluate(() => localStorage.setItem('closet-test-access-token', 'web-session:' + crypto.randomUUID()))
  await page.goto('/settings/account')
  await expect(page.getByText('closet_test', { exact: true })).toBeVisible()
  const next = 'web-session:9ae20472-aeb7-4db6-93d4-d508b23d5464'
  await page.route('**/graphql', async route => {
    if (route.request().postDataJSON().query.includes('mutation Logout')) {
      await page.evaluate(marker => localStorage.setItem('closet-test-access-token', marker), next)
    }
    await route.fallback()
  })
  await page.getByRole('button', { name: '로그아웃', exact: true }).click()
  await expect.poll(() => mockApi.operations.includes('Logout')).toBe(true)
  await expect(page.getByRole('button', { name: '로그아웃', exact: true })).toBeEnabled()
  expect(await page.evaluate(() => localStorage.getItem('closet-test-access-token'))).toBe(next)
})
