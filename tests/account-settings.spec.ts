import { test, expect } from './support/fixture'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

function viewer(id: string, heightCm: number, thighCircumferenceCm: number | null = null) {
  return {
    id, displayName: id, email: null, isTemporary: true,
    styleProfile: {
      gender: 'male', bodyBuild: 'average', heightCm, weightKg: 65,
      chestCircumferenceCm: null, waistCircumferenceCm: null, hipCircumferenceCm: null, thighCircumferenceCm,
      shoulderWidthCm: null, inseamCm: null, preferredFit: 'regular', preferredStyles: [],
    },
    wearReminderPreferences: { enabled: false, intervalDays: 7, combinationReminderEnabled: true, itemReminderEnabled: true },
  }
}

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`허벅지둘레를 저장·새로고침·삭제하고 ${viewport.width}px 화면에서 표시한다`, async ({ page, mockApi }) => {
    void mockApi
    await page.setViewportSize(viewport)
    let currentViewer = viewer('허벅지 치수 테스트', 176)
    const savedInputs: Array<{ thighCircumferenceCm: number | null }> = []
    await page.route('**/graphql', async (route) => {
      const { query, variables = {} } = route.request().postDataJSON()
      let data: unknown
      if (query.includes('query Me ')) {
        expect(query).toContain('thighCircumferenceCm')
        data = { me: currentViewer }
      } else if (query.includes('mutation UpdateMyStyleProfile')) {
        savedInputs.push(variables.input)
        currentViewer = { ...currentViewer, styleProfile: { ...currentViewer.styleProfile, ...variables.input } }
        data = { updateMyStyleProfile: currentViewer }
      } else {
        await route.fallback()
        return
      }
      await route.fulfill({ json: { data } })
    })

    await page.goto('/settings/style-profile')
    const thigh = page.getByLabel('허벅지둘레', { exact: false })
    const save = page.getByRole('button', { name: '프로필 저장', exact: true })
    await expect(save).toBeDisabled()
    await expect(thigh).toBeHidden()
    await page.locator('summary').filter({ hasText: '상세 신체 치수' }).click()
    await expect(thigh).toHaveAttribute('min', '20')
    await expect(thigh).toHaveAttribute('max', '150')
    await thigh.fill('70')
    await expect(save).toBeEnabled()
    await thigh.fill('')
    await expect(save).toBeDisabled()
    await thigh.fill('19')
    expect(await thigh.evaluate((input: HTMLInputElement) => input.validity.rangeUnderflow)).toBe(true)
    await page.locator('summary').filter({ hasText: '상세 신체 치수' }).click()
    await expect(thigh).toBeHidden()
    await save.click()
    await expect(thigh).toBeVisible()
    expect(savedInputs).toHaveLength(0)

    await thigh.fill('70')
    await save.click()
    await expect.poll(() => savedInputs.length).toBe(1)
    expect(savedInputs[0]?.thighCircumferenceCm).toBe(70)
    await expect(page.getByText('AI 룩북 프로필을 저장했어요.', { exact: true })).toBeVisible()
    await expect(save).toBeDisabled()
    await page.reload()
    await expect(thigh).toBeHidden()
    await page.locator('summary').filter({ hasText: '상세 신체 치수' }).click()
    await expect(thigh).toHaveValue('70')
    await thigh.scrollIntoViewIfNeeded()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    const box = await thigh.boundingBox()
    expect(box).not.toBeNull()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width)
    const proofDirectory = resolve('.playwright-mcp/thigh-profile-review')
    await mkdir(proofDirectory, { recursive: true })
    await page.screenshot({ path: resolve(proofDirectory, `style-profile-${viewport.width}.png`) })

    await thigh.fill('')
    await save.click()
    await expect.poll(() => savedInputs.length).toBe(2)
    expect(savedInputs[1]?.thighCircumferenceCm).toBeNull()
    await page.reload()
    await page.locator('summary').filter({ hasText: '상세 신체 치수' }).click()
    await expect(thigh).toHaveValue('')
  })
}

test.describe('로그인 화면', () => {
  test.use({ seedMockSession: false })

  for (const destination of ['/plan?view=month&month=2027-02', '/closet?season=spring&q=shirt#results']) {
    test(`로그인 후 요청한 경로와 검색 조건을 복원한다 ${destination}`, async ({ page, mockApi }) => {
      void mockApi
      await page.route('**/graphql', async route => {
        if (!route.request().postDataJSON().query.includes('mutation TestLogin')) return route.fallback()
        expect(route.request().postDataJSON().query).not.toContain('accessToken')
        expect(route.request().headers()['x-closet-web-session']).toMatch(/^web-session:/)
        await route.fulfill({ json: { data: { testLogin: { viewer: viewer('e2e-user', 175) } } } })
      })
      await page.goto(destination)
      await expect(page).toHaveURL('/login')
      await page.getByLabel('테스트 ID', { exact: true }).fill('qa_test')
      await page.getByLabel('비밀번호').fill('fake-password')
      await page.getByRole('button', { name: '테스트 로그인' }).click()
      await expect(page).toHaveURL(destination)
      expect(await page.evaluate(() => localStorage.getItem('closet-test-access-token'))).toMatch(/^web-session:/)
    })
  }

  for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    test(`${viewport.width}px: 로그인에서 새 비밀번호 안내와 시도 제한 오류를 표시한다`, async ({ page, mockApi }, testInfo) => {
      void mockApi
      await page.setViewportSize(viewport)
      const message = '로그인 시도 횟수를 초과했어요. 잠시 후 다시 시도해주세요.'
      await page.route('**/graphql', async route => {
        if (!route.request().postDataJSON().query.includes('mutation TestLogin')) return route.fallback()
        await route.fulfill({ json: { data: null, errors: [{ message, extensions: { code: 'LOGIN_RATE_LIMITED' } }] } })
      })
      await page.goto('/login')
      await expect(page.getByText(/새 비밀번호는 12자 이상/)).toBeVisible()
      await page.getByLabel('테스트 ID', { exact: true }).fill('qa_test')
      await page.getByLabel('비밀번호', { exact: true }).fill('1234')
      await page.getByRole('button', { name: '테스트 로그인' }).click()
      await expect(page.getByRole('alert')).toHaveText(message)
      await expect(page).toHaveURL('/login')
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      await page.screenshot({ path: testInfo.outputPath('login.png'), fullPage: true, animations: 'disabled' })
    })
  }

  test('로그인 ID는 영문·숫자·점·밑줄·하이픈만 허용하며 브라우저 오류를 내지 않는다', async ({ page, mockApi }) => {
    void mockApi
    await page.goto('/login')
    const loginId = page.getByLabel('테스트 ID', { exact: true })
    for (const value of ['closet_test', 'closet.test-01', 'USER123']) {
      await loginId.fill(value)
      expect(await loginId.evaluate((input: HTMLInputElement) => input.checkValidity())).toBe(true)
    }
    for (const value of ['한글아이디', 'has space', 'slash/name']) {
      await loginId.fill(value)
      expect(await loginId.evaluate((input: HTMLInputElement) => input.validity.patternMismatch)).toBe(true)
      expect(await loginId.evaluate((input: HTMLInputElement) => input.checkValidity())).toBe(false)
    }
  })
})

test('프로필 저장 중 다른 계정으로 로그인해도 늦은 응답이 새 계정과 로컬 프로필을 덮지 않는다', async ({ page, mockApi }) => {
  void mockApi
  const accountA = viewer('계정 A', 175)
  const accountB = viewer('계정 B', 162)
  let currentViewer = accountA
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  let saving = false
  await page.route('**/graphql', async (route) => {
    const { query, variables = {} } = route.request().postDataJSON()
    let data: unknown
    if (query.includes('query Me ')) data = { me: currentViewer }
    else if (query.includes('query MyAccount ')) data = { myAccount: { displayName: currentViewer.displayName, email: null, loginId: currentViewer.id === accountA.id ? 'account_a' : 'account_b' } }
    else if (query.includes('mutation UpdateMyStyleProfile')) {
      saving = true
      await gate
      data = { updateMyStyleProfile: { ...accountA, styleProfile: variables.input } }
    } else if (query.includes('mutation Logout')) data = { logout: true }
    else if (query.includes('mutation TestLogin')) {
      currentViewer = accountB
      data = { testLogin: { viewer: accountB } }
    } else { await route.fallback(); return }
    await route.fulfill({ json: { data } })
  })
  try {
    await page.goto('/settings/style-profile')
    await page.getByLabel('키', { exact: false }).fill('185')
    await page.getByRole('button', { name: '프로필 저장', exact: true }).click()
    await expect.poll(() => saving).toBe(true)
    await page.getByRole('link', { name: 'AI 룩북 프로필 닫기' }).click()
    await page.getByRole('link', { name: '계정 관리', exact: true }).click()
    await page.getByRole('button', { name: /로그아웃/ }).click()
    await expect(page.getByRole('button', { name: '테스트 로그인' })).toBeVisible()
    await page.getByLabel('테스트 ID', { exact: true }).fill('account_b')
    await page.getByLabel('비밀번호', { exact: true }).fill('fake-password')
    await page.getByRole('button', { name: '테스트 로그인' }).click()
    await expect(page).toHaveURL('/plan')
    const response = page.waitForResponse((response) => response.request().postData()?.includes('mutation UpdateMyStyleProfile') ?? false)
    release()
    await response
    await page.getByRole('navigation', { name: '주요 메뉴' }).getByRole('link', { name: '설정', exact: true }).click()
    await page.getByRole('link', { name: '계정 관리', exact: true }).click()
    await expect(page.getByText('계정 B', { exact: true })).toBeVisible()
    await expect(page.getByText('account_b', { exact: true })).toBeVisible()
    await page.getByRole('link', { name: '계정 관리 닫기', exact: true }).click()
    await page.getByRole('link', { name: /AI 룩북 프로필/ }).click()
    await expect(page.getByLabel('키', { exact: false })).toHaveValue('162')
    await expect(page.getByText('AI 룩북 프로필을 저장했어요.', { exact: true })).toHaveCount(0)
  } finally { release() }
})

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`${viewport.width}px: 룩북 프로필 예시와 핏은 입력에 반응하고 미저장 변경을 보호한다`, async ({ page, mockApi }, testInfo) => {
    void mockApi
    await page.setViewportSize(viewport)
    const currentViewer = viewer('룩북 프로필 예시', 176)
    let saved = 0
    await page.route('**/graphql', async route => {
      const { query } = route.request().postDataJSON()
      if (query.includes('query Me ')) {
        await route.fulfill({ json: { data: { me: currentViewer } } })
      } else if (query.includes('mutation UpdateMyStyleProfile')) {
        saved++
        await route.fulfill({ json: { data: { updateMyStyleProfile: currentViewer } } })
      } else await route.fallback()
    })

    await page.goto('/settings')
    await page.getByRole('link', { name: /AI 룩북 프로필/ }).click()
    const profile = page.getByRole('dialog', { name: 'AI 룩북 프로필' })
    const preview = profile.getByRole('region', { name: '입력 정보 미리보기' })
    await expect(preview).toContainText('176cm · 보통 체형')
    const outline = preview.locator('[data-silhouette-outline]')
    const original = await outline.getAttribute('d')
    const proportions = preview.locator('[data-profile-proportions]')
    const initialTransform = await proportions.getAttribute('transform')
    await profile.getByLabel('키', { exact: false }).fill('182')
    await profile.getByLabel('키', { exact: false }).press('Enter')
    await expect(profile.getByLabel('몸무게', { exact: false })).toBeFocused()
    await profile.getByLabel('몸무게', { exact: false }).press('Enter')
    expect(saved).toBe(0)
    await expect(proportions).not.toHaveAttribute('transform', initialTransform!)
    await profile.getByRole('radio', { name: '근육형' }).click()
    await expect(preview).toContainText('182cm · 근육형 체형')
    await expect(preview.locator('svg')).toHaveAttribute('data-body-build', 'athletic')
    await expect(outline).not.toHaveAttribute('d', original!)
    await expect(preview.locator('svg')).toHaveAttribute('data-geometry-animating', 'false')
    const originalShape = await outline.getAttribute('d')
    await profile.getByLabel('몸무게', { exact: false }).fill('80')
    await expect(preview).toContainText('80kg')
    await expect(outline).toHaveAttribute('d', originalShape!)
    const fit = profile.getByRole('button', { name: /^여유롭게/ })
    await fit.click()
    await expect(fit).toHaveAttribute('aria-pressed', 'true')
    const save = profile.getByRole('button', { name: '프로필 저장' })
    await expect(save).toBeInViewport({ ratio: 1 })
    await expect(save).toBeEnabled()
    await profile.locator('.style-profile-scroll').evaluate(node => node.scrollTo({ top: 0 }))
    await expect(fit).toBeInViewport({ ratio: 1 })
    await page.screenshot({ path: testInfo.outputPath('profile-preview.png'), animations: 'disabled' })

    const expandedPreviewBox = (await preview.boundingBox())!
    const dimensions = profile.locator('summary').filter({ hasText: '상세 신체 치수' })
    await dimensions.click()
    await expect(profile.getByText('그림에 표시된 위치를 참고해 입력하세요. 모르는 항목은 비워두어도 괜찮아요.')).toBeVisible()
    await expect(profile.locator('.profile-silhouette')).toHaveCount(1)
    await expect(profile.locator('.style-profile-measure-guide')).toHaveCount(6)
    expect(await preview.boundingBox()).toEqual(expandedPreviewBox)
    await page.screenshot({ path: testInfo.outputPath('profile-expanded.png'), animations: 'disabled' })
    const chestGuide = profile.locator('[data-guide-measurement="chestCircumferenceCm"] .profile-body-outline path').first()
    const originalGuide = await chestGuide.getAttribute('d')
    await profile.getByLabel('가슴둘레', { exact: false }).fill('96')
    await expect(preview.locator('[data-measurement="chestCircumferenceCm"]')).toHaveAttribute('data-filled', 'true')
    await expect(chestGuide).toHaveAttribute('d', originalGuide!)
    await expect(profile.getByLabel('가슴둘레', { exact: true })).toBeFocused()
    await profile.getByLabel('가슴둘레', { exact: true }).press('Enter')
    await expect(profile.getByLabel('허리둘레', { exact: true })).toBeFocused()
    await expect(dimensions).toContainText('1개 치수 입력됨')
    await expect(outline).not.toHaveAttribute('d', originalShape!)
    await expect(preview.locator('svg')).toHaveAttribute('data-geometry-animating', 'false')
    const chestShape = await outline.getAttribute('d')
    await profile.getByLabel('가슴둘레', { exact: false }).fill('999')
    await expect(outline).toHaveAttribute('d', originalShape!)
    await profile.getByLabel('가슴둘레', { exact: false }).fill('96')
    await expect(outline).toHaveAttribute('d', chestShape!)
    await profile.getByLabel('인심', { exact: false }).fill('90')
    await expect(outline).not.toHaveAttribute('d', chestShape!)
    await expect(preview.locator('svg')).toHaveAttribute('data-geometry-animating', 'false')
    await expect(preview.locator('[data-measurement="inseamCm"]')).toHaveAttribute('data-filled', 'true')
    await expect(profile.getByLabel('인심', { exact: true })).toHaveValue('90')
    await expect(profile.locator('.profile-silhouette')).toHaveCount(1)
    await profile.getByLabel('인심', { exact: false }).scrollIntoViewIfNeeded()
    const scrolledPreviewBox = (await preview.boundingBox())!
    expect(scrolledPreviewBox.height).toBeCloseTo(expandedPreviewBox.height, 0)
    expect(scrolledPreviewBox.y).toBeLessThan(expandedPreviewBox.y)
    if (viewport.width === 390) await expect(preview).not.toBeInViewport()
    await expect(save).toBeInViewport({ ratio: 1 })
    // 공간이 충분한 화면에서는 치수 제목부터 보여주며 입력값과 가이드가 함께 표시된다.
    await profile.locator('.style-profile-scroll').evaluate(node => {
      const details = node.querySelector('.style-profile-measurements')!
      node.scrollTop += details.getBoundingClientRect().top - node.getBoundingClientRect().top - 8
    })
    await page.screenshot({ path: testInfo.outputPath('profile-measurements.png'), animations: 'disabled' })
    await dimensions.click()
    await expect(profile.getByLabel('가슴둘레', { exact: false })).toBeHidden()
    await profile.locator('.style-profile-scroll').evaluate(node => node.scrollTo({ top: 0 }))
    await page.screenshot({ path: testInfo.outputPath('profile-proportions.png'), animations: 'disabled' })

    const back = profile.getByRole('link', { name: 'AI 룩북 프로필 닫기' })
    await back.click()
    const confirm = page.getByRole('alertdialog', { name: '변경사항을 저장하지 않고 나갈까요?' })
    await expect(confirm).toBeVisible()
    await expect(confirm.getByRole('button', { name: '계속 입력하기' })).toBeFocused()
    await confirm.getByRole('button', { name: '계속 입력하기' }).click()
    await expect(confirm).toHaveCount(0)
    await expect(back).toBeFocused()
    await expect(profile.getByLabel('키', { exact: false })).toHaveValue('182')
    await expect(fit).toHaveAttribute('aria-pressed', 'true')

    await page.evaluate(() => history.back())
    await expect(confirm).toBeVisible()
    await confirm.getByRole('button', { name: '저장하지 않고 나가기' }).click()
    await expect(page).toHaveURL(/\/settings$/)
    expect(saved).toBe(0)
  })
}

test('실루엣은 연속 치수 입력을 보간하고 동작 줄이기에서는 즉시 반영한다', async ({ page, mockApi }) => {
  void mockApi
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/settings/style-profile')
  const profile = page.getByRole('dialog', { name: 'AI 룩북 프로필' })
  await profile.getByRole('radio', { name: '보통' }).click()
  await profile.locator('summary').filter({ hasText: '상세 신체 치수' }).click()
  const waistInput = profile.getByLabel('허리둘레', { exact: false })
  await waistInput.fill('75')
  const preview = profile.getByRole('region', { name: '입력 정보 미리보기' })
  const svg = preview.locator('svg')
  await expect(svg).toHaveAttribute('data-geometry-animating', 'false')
  const samples = await waistInput.evaluate(async input => {
    const svg = document.querySelector<SVGSVGElement>('.profile-silhouette')!
    const line = svg.querySelector('[data-measurement="waistCircumferenceCm"] line')!
    const width = () => Number(line.getAttribute('x2')) - Number(line.getAttribute('x1'))
    const change = (value: string) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
    const values = [width()]
    change('100')
    const start = performance.now()
    let retargeted = false
    await new Promise<void>(resolve => {
      const frame = (now: number) => {
        values.push(width())
        if (!retargeted && now - start > 90) {
          change('120')
          retargeted = true
        }
        if (now - start > 600) resolve()
        else requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    })
    return values
  })
  await expect(svg).toHaveAttribute('data-geometry-animating', 'false')
  await expect(waistInput).toHaveValue('120')
  expect(new Set(samples).size).toBeGreaterThan(4)
  expect(samples.at(-1)!).toBeGreaterThan(samples[0])
  expect(samples.every((value, index) => index === 0 || value >= samples[index - 1] - .01)).toBe(true)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const reduced = await waistInput.evaluate(async input => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '85')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    return document.querySelector('.profile-silhouette')?.getAttribute('data-geometry-animating')
  })
  expect(reduced).toBe('false')
  await expect(svg).toHaveAttribute('data-geometry-animating', 'false')
  await expect(waistInput).toHaveValue('85')
})


test('짧은 모바일 화면에서 치수를 열기 전후로 실루엣 크기와 스크롤 위치가 안정적이다', async ({ page, mockApi }) => {
  void mockApi
  await page.setViewportSize({ width: 375, height: 667 })
  await page.goto('/settings/style-profile')
  const profile = page.getByRole('dialog', { name: 'AI 룩북 프로필' })
  const preview = profile.getByRole('region', { name: '입력 정보 미리보기' })
  const scroller = profile.locator('.style-profile-scroll')
  const dimensions = profile.locator('summary').filter({ hasText: '상세 신체 치수' })
  await expect(preview).toBeVisible()
  const initial = (await preview.boundingBox())!
  for (const top of [16, 30, 8, 0]) {
    await scroller.evaluate((node, scrollTop) => node.scrollTo({ top: scrollTop, behavior: 'instant' }), top)
    await expect.poll(() => scroller.evaluate(node => node.scrollTop)).toBe(top)
    const bounds = (await preview.boundingBox())!
    expect(bounds.height).toBeCloseTo(initial.height, 0)
    expect(bounds.y).toBeCloseTo(initial.y - top, 0)
  }
  await dimensions.scrollIntoViewIfNeeded()
  const before = (await preview.boundingBox())!
  const beforeScroll = await scroller.evaluate(node => node.scrollTop)
  await dimensions.click()
  await expect(profile.locator('.style-profile-measure-fields')).toBeVisible()
  expect(await preview.boundingBox()).toEqual(before)
  expect(await scroller.evaluate(node => node.scrollTop)).toBe(beforeScroll)
  await profile.getByLabel('인심', { exact: true }).scrollIntoViewIfNeeded()
  await expect(preview).not.toBeInViewport()
  await expect(profile.getByRole('button', { name: '프로필 저장' })).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
