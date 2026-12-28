import { expect, type Page } from '@playwright/test'

export function creditConfirmation(page: Page, kind: 'recommendation' | 'preview') {
  const name = kind === 'recommendation' ? 'AI 코디 추천을 받을까요?' : 'AI 룩북을 만들까요?'
  return page.getByRole('dialog', { name, exact: true })
}

export async function confirmCredit(page: Page, kind: 'recommendation' | 'preview') {
  const dialog = creditConfirmation(page, kind)
  const name = kind === 'recommendation' ? '추천받기' : '만들기'
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name, exact: true }).click()
  await expect(dialog).toHaveCount(0)
}
