import type { Page } from '@playwright/test'
import { expect, test } from './support/fixture'

interface Preferences {
  enabled: boolean
  intervalDays: number
  combinationReminderEnabled: boolean
  itemReminderEnabled: boolean
}

const enabledPreferences: Preferences = { enabled: true, intervalDays: 7, combinationReminderEnabled: true, itemReminderEnabled: true }

/** 테스트 계정의 설정·기록 응답만 대체하며 실제 저장 여부는 공용 메모리 API에서 확인한다. */
async function installReminder(page: Page, options: {
  preferences?: Partial<Preferences>
  kind?: 'exact' | 'combination' | 'item'
  daysAgo?: number
  loadError?: boolean
} = {}) {
  const state = {
    preferences: { ...enabledPreferences, ...options.preferences },
    queries: [] as Array<Record<string, unknown>>,
    failNextSave: false,
  }
  const viewer = () => ({
    id: 'e2e-user', displayName: '리마인드 테스트', email: null, isTemporary: true,
    styleProfile: { gender: null, bodyBuild: null, heightCm: null, weightKg: null, chestCircumferenceCm: null, waistCircumferenceCm: null, hipCircumferenceCm: null, shoulderWidthCm: null, inseamCm: null, preferredFit: 'regular', preferredStyles: [] },
    wearReminderPreferences: state.preferences,
  })
  await page.route('**/graphql', async (route) => {
    const { query, variables = {} } = route.request().postDataJSON()
    let data: unknown
    if (query.includes('query Me ')) data = { me: viewer() }
    else if (query.includes('mutation UpdateWearReminderPreferences')) {
      if (state.failNextSave) {
        state.failNextSave = false
        await route.fulfill({ json: { errors: [{
          message: '최근 착용 리마인드 설정을 저장하지 못했어요.',
          extensions: { code: 'WEAR_REMINDER_PREFERENCES_UPDATE_FAILED' },
        }] } })
        return
      }
      state.preferences = variables.input
      data = { updateWearReminderPreferences: viewer() }
    } else if (query.includes('query RecentWearConflict')) {
      state.queries.push(variables.input)
      if (options.loadError) {
        await route.fulfill({ json: { errors: [{ message: '테스트 기록 조회 실패' }] } })
        return
      }
      const daysAgo = options.daysAgo ?? 1
      const wornDate = new Date(`${variables.input.targetDate}T00:00:00Z`)
      wornDate.setUTCDate(wornDate.getUTCDate() - daysAgo)
      data = { recentWearConflict: daysAgo <= variables.input.intervalDays ? {
        kind: options.kind ?? 'exact', wornDate: wornDate.toISOString().slice(0, 10),
        itemIds: options.kind === 'item' ? ['item-1'] : ['item-1', 'item-2'], outfitName: '지난 코디',
      } : null }
    } else {
      await route.fallback()
      return
    }
    await route.fulfill({ json: { data } })
  })
  return state
}

async function openSave(page: Page) {
  await page.goto('/lookbook/new?items=item-1,item-2')
  await page.getByRole('button', { name: '코디 저장하기', exact: true }).click()
  const save = page.getByRole('dialog', { name: '이 코디를 저장할까요?', exact: true })
  await save.getByRole('textbox', { name: '코디 이름' }).fill('리마인드 확인 코디')
  await save.getByRole('button', { name: '캐주얼', exact: true }).click()
  return save
}

test('기존 알림 설정이 켜져 있어도 저장을 중단하지 않고 설정 메뉴에서 제거한다', async ({ page, mockApi }) => {
  mockApi.outfits = []
  const state = await installReminder(page)
  await page.goto('/settings/wear-reminder')
  await expect(page).toHaveURL('/settings')
  await expect(page.getByRole('link', { name: '최근 착용 알림' })).toHaveCount(0)
  const save = await openSave(page)
  await save.getByRole('button', { name: '코디북에 저장', exact: true }).click()
  await expect(page).toHaveURL('/lookbook')
  expect(state.queries).toHaveLength(0)
  expect(mockApi.outfits).toHaveLength(1)
})

test('주간 플래너에서 기존 알림 설정과 무관하게 배정한다', async ({ page, mockApi }) => {
  const state = await installReminder(page)
  await page.goto('/plan?view=week')
  await page.getByRole('button', { name: '일주일 코디 설정', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '주간 코디 편집', exact: true })
  await editor.getByRole('group', { name: '배정할 코디 목록' }).locator('.planner-week-outfit-pick').first().click()
  await editor.getByRole('button', { name: '변경사항 저장', exact: true }).click()
  await expect.poll(() => mockApi.plannerEntries.length).toBe(1)
  expect(state.queries).toHaveLength(0)
})

test('하루 플래너에서 선택 날짜에 바로 배정한다', async ({ page, mockApi }) => {
  const date = '2026-11-04'
  const state = await installReminder(page)
  await page.goto(`/plan?view=today&date=${date}`)
  await page.getByRole('button', { name: '코디북에서 고르기', exact: true }).click()
  const picker = page.getByRole('dialog', { name: '코디 고르기' })
  await picker.getByRole('button', { name: /기본 코디/ }).click()
  await picker.getByRole('button', { name: /에 담기/ }).click()
  await expect(picker).toHaveCount(0)
  expect(mockApi.plannerEntries.map((entry) => entry.date)).toEqual([date])
  expect(state.queries).toHaveLength(0)
})
