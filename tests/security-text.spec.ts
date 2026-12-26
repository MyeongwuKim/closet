import { createWardrobeItem, expect, test } from './support/fixture'

test('옷 이름과 브랜드의 기호와 태그 형태 문자를 화면과 접근성 이름에 그대로 표시한다', async ({ page, mockApi }) => {
  const name = '셔츠 <b>봄</b> & "여름"'
  const brandName = "옷장 <i>기본</i> & '가을'"
  mockApi.wardrobeItems = [createWardrobeItem({ id: 'text-sample', name, brandName })]
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', entry => {
    if (entry.type() === 'error' && /content.security.policy/i.test(entry.text())) errors.push(entry.text())
  })
  await page.goto('/closet')
  const card = page.locator('[data-wardrobe-id="text-sample"]')
  await expect(card.getByText(name, { exact: true })).toBeVisible()
  await expect(card.getByText(brandName, { exact: true })).toBeVisible()
  await expect(card.locator('b, i')).toHaveCount(0)
  await card.getByRole('button', { name: name + ' 옷 상세 보기', exact: true }).click()
  await expect(page.getByRole('dialog').getByRole('heading', { name, exact: true })).toBeVisible()
  expect(errors).toEqual([])
})
