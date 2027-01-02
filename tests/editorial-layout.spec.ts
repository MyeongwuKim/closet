import { readFileSync } from 'node:fs'
import { createOutfit, createWardrobeItem, expect, test } from './support/fixture'

const today = '2026-12-02'
const sampleItems = [
  createWardrobeItem({ id: 'editorial-outer', name: '왁스 코튼 재킷', category: 'outer', subcategory: '재킷', colorName: '올리브', colorHex: '#454a35', seasons: ['autumn', 'winter'] }),
  createWardrobeItem({ id: 'editorial-top', name: '케이블 니트', category: 'top', subcategory: '니트', colorName: '크림', colorHex: '#e2d8bd', seasons: ['winter'] }),
  createWardrobeItem({ id: 'editorial-bottom', name: '울 슬랙스', category: 'bottom', subcategory: '슬랙스', colorName: '차콜', colorHex: '#343536', seasons: ['autumn', 'winter'] }),
  createWardrobeItem({ id: 'editorial-shoes', name: '페니 로퍼', category: 'shoes', subcategory: '로퍼', colorName: '브라운', colorHex: '#6d4a33', seasons: ['spring', 'autumn'] }),
]

/** 기본 회귀 검사는 모의 아이템을 사용한다. 선택적으로 지정한 샘플 사진 시트는 원본을 수정하지 않고 SVG 뷰포트로 각 옷을 보여준다. */
const sampleSheet = process.env.WEARROOM_UI_PREVIEW_SHEET
const previewSide = 1254
const previewOrigin = 'http://127.0.0.1:4173/__editorial-photos'

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`${viewport.width}px: 곡선형 일간 갤러리와 주간·월간 및 카탈로그의 사진 배치를 유지한다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.clock.setFixedTime(new Date(`${today}T03:00:00Z`))
    if (sampleSheet) {
      const encoded = readFileSync(sampleSheet).toString('base64')
      await page.route('**/__editorial-photos/*.svg', async (route) => {
        const index = Number(new URL(route.request().url()).pathname.match(/(\d+)\.svg$/)?.[1])
        const side = previewSide / 2
        const x = index % 2 * side
        const y = Math.floor(index / 2) * side
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${side} ${side}" width="${side}" height="${side}"><image href="data:image/png;base64,${encoded}" width="${previewSide}" height="${previewSide}"/></svg>`
        await route.fulfill({ contentType: 'image/svg+xml', body: svg })
      })
    }
    mockApi.wardrobeItems = sampleItems.map((item, index) => ({ ...item, displayImageAsset: sampleSheet ? { deliveryUrl: `${previewOrigin}/${index}.svg` } : null }))
    const outfit = (id: string, name: string, itemIndexes: number[]) => createOutfit({ id, name, style: 'casual', seasons: ['winter'], items: itemIndexes.map((index, layerOrder) => ({ wardrobeItemId: sampleItems[index].id, layerOrder })) })
    const work = outfit('editorial-work', '차분한 출근 코디', [0, 1, 2, 3])
    const casual = outfit('editorial-casual', '편안한 니트 코디', [1, 2, 3])
    const weekend = outfit('editorial-weekend', '주말 레이어드', [0, 2, 3])
    mockApi.outfits = [work, casual, weekend]
    mockApi.plannerEntries = ['2026-11-30', '2026-12-01', today, '2026-12-04', '2026-12-06', '2026-12-08', '2026-12-12', '2026-12-18', '2026-12-22', '2026-12-29'].map((date, index) => {
      const saved = date === today ? work : [work, casual, weekend][index % 3]
      return { date, title: null, wornAt: date < today ? `${date}T04:00:00Z` : null, occasion: null, weatherSummary: null, temperatureC: null, outfit: { ...saved, plannerOnly: true } }
    })

    const screenshot = async (name: string) => {
      if (sampleSheet) await expect.poll(() => page.locator('img[src*="__editorial-photos"]').evaluateAll((images) => images.filter((img) => {
        const bounds = img.getBoundingClientRect()
        return bounds.bottom > 0 && bounds.top < window.innerHeight
      }).every((img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0))).toBe(true)
      await page.screenshot({ path: testInfo.outputPath(`${name}.png`), animations: 'disabled' })
    }
    await page.goto('/plan?view=today')
    const gallery = page.getByRole('region', { name: '날짜별 착장 갤러리' })
    const focusedDate = gallery.locator('[data-position="center"]')
    await expect(focusedDate).toHaveAttribute('data-date', today)
    await expect(focusedDate.locator('.outfit-item-compartment')).toHaveCount(4)
    const center = (await focusedDate.boundingBox())!
    const side = (await gallery.locator('[data-position="next"]').boundingBox())!
    expect(center.width * center.height).toBeGreaterThan(side.width * side.height)
    await expect(page.getByRole('button', { name: 'AI 코디 추천', exact: true })).toHaveCount(0)
    await expect(page.getByRole('group', { name: '일간 날짜 선택' })).toHaveCount(0)
    const viewOutfit = focusedDate.getByRole('link', { name: '코디 보기', exact: true })
    await expect(viewOutfit).toHaveAttribute('href', /plan\/2026-12-02/)
    const viewBounds = (await viewOutfit.boundingBox())!
    const mobile = viewport.width < 768
    const actionArea = mobile ? page.locator('.mobile-recommendation-slot') : focusedDate
    const changeBounds = (await actionArea.getByRole('button', { name: 'AI 코디 변경' }).boundingBox())!
    if (mobile) {
      await expect(focusedDate.getByRole('button', { name: 'AI 코디 변경' })).toHaveCount(0)
      expect(viewBounds.y + viewBounds.height).toBeLessThan(changeBounds.y)
    } else {
      expect(viewBounds.y).toBeCloseTo(changeBounds.y, 0)
      expect(viewBounds.x + viewBounds.width).toBeLessThan(changeBounds.x)
    }
    await screenshot('daily')
    // 한 장 안에 날짜와 그 날짜에 저장된 착장이 있고, 스와이프는 사진이 아닌 날짜를 바꾼다.
    const track = (await gallery.locator('.plan-gallery-track').boundingBox())!
    await page.mouse.move(track.x + track.width * .65, track.y + track.height * .5)
    await page.mouse.down()
    await page.mouse.move(track.x + track.width * .32, track.y + track.height * .5, { steps: 8 })
    await page.mouse.up()
    await expect(focusedDate).toHaveAttribute('data-date', '2026-12-03')
    await expect(page).toHaveURL(/date=2026-12-03/)
    await expect(focusedDate.getByText('코디 미정', { exact: true })).toBeVisible()
    await expect(focusedDate.getByRole('button', { name: '코디북에서 고르기' })).toBeVisible()
    const todayReturn = focusedDate.locator('.plan-gallery-date').getByRole('button', { name: '오늘', exact: true })
    await expect(todayReturn).toBeVisible()
    await expect(page.locator('.plan-gallery-toolbar').getByRole('button', { name: '오늘', exact: true })).toHaveCount(0)
    await expect(gallery.getByRole('button', { name: '다음 날짜', exact: true })).toHaveAttribute('aria-description', '2026-12-04 일간 플래너 보기')
    const choices = await focusedDate.locator('.decision-option').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()))
    expect(choices[0].y).toBeCloseTo(choices[1].y, 0)
    const suggest = (await actionArea.getByRole('button', { name: '내일 코디 추천' }).boundingBox())!
    expect(suggest.y).toBeGreaterThan(choices[0].bottom)
    if (mobile) expect(suggest).toEqual(changeBounds)
    else expect(suggest.width).toBeCloseTo(choices[1].right - choices[0].left, 0)
    await screenshot('daily-empty')
    await focusedDate.getByRole('button', { name: '코디북에서 고르기' }).click()
    const outfitPicker = page.getByRole('dialog', { name: '코디 고르기', exact: true })
    await expect(outfitPicker.getByRole('region', { name: '코디 탐색' })).toBeVisible()
    await screenshot('picker-gallery')
    await outfitPicker.getByRole('button', { name: '목록 보기' }).click()
    await screenshot('picker-list')
    await outfitPicker.getByRole('button', { name: '코디 고르기 닫기' }).click()
    await focusedDate.getByRole('link', { name: '옷 직접 고르기' }).click()
    const composer = page.getByRole('dialog', { name: '코디 맞춰보기' })
    if (viewport.width < 768) {
      const quick = composer.getByRole('region', { name: '옷장 빠른 선택' })
      await quick.getByRole('button', { name: '케이블 니트 빠르게 담기' }).click()
      await quick.getByRole('button', { name: '울 슬랙스 빠르게 담기' }).click()
      await expect(composer.getByText('선택한 아이템 2개', { exact: true })).toBeVisible()
      await expect(quick).not.toContainText(/개 담김|MY CLOSET/)
      await screenshot('picker-manual-compact')
      await composer.getByRole('button', { name: '신발 아이템 고르기' }).click()
      await page.getByRole('button', { name: '옷장 펼치기', exact: true }).click()
      await expect(page.getByRole('button', { name: '페니 로퍼 코디에 추가' })).toBeVisible()
      await screenshot('picker-manual-expanded')
      await page.getByRole('button', { name: '옷장 닫기' }).click()
    }
    await composer.getByRole('button', { name: '코디 만들기 닫기' }).click()
    if (viewport.width < 768) await page.getByRole('alertdialog', { name: '코디 만들기를 닫을까요?' }).getByRole('button', { name: '닫기', exact: true }).click()
    await expect(focusedDate).toHaveAttribute('data-date', '2026-12-03')
    await gallery.getByRole('button', { name: '다음 날짜', exact: true }).click()
    await expect(focusedDate).toHaveAttribute('data-date', '2026-12-04')
    await expect(focusedDate.getByText(work.name, { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: '코디북에서 고르기' })).toHaveCount(0)
    await page.getByRole('button', { name: '오늘', exact: true }).click()
    await expect(focusedDate).toHaveAttribute('data-date', today)
    await expect(focusedDate.locator('.plan-gallery-date .plan-gallery-today-tag')).toHaveText('오늘')
    await page.getByRole('radio', { name: '주간' }).click()
    await expect(page.locator('[data-plan-date]')).toHaveCount(7)
    const todayRow = page.locator(`[data-plan-date="${today}"]`)
    const firstRow = page.locator('[data-plan-date]').first()
    await expect(todayRow.getByText(work.name)).toBeVisible()
    await expect(todayRow.locator('.plan-week-date')).toHaveAttribute('data-current', 'true')
    await expect(todayRow.locator('.plan-week-photo')).toHaveCount(4)
    await expect(firstRow.getByText('착용 완료', { exact: true })).toBeVisible()
    expect((await todayRow.boundingBox())!.height).toBeGreaterThan((await firstRow.boundingBox())!.height)
    if (viewport.width < 640) {
      expect((await todayRow.locator('.plan-week-thumbnails').boundingBox())!.width)
        .toBeGreaterThan((await firstRow.locator('.plan-week-thumbnails').boundingBox())!.width)
    }
    await screenshot('week')
    await page.getByRole('button', { name: '일주일 코디 설정', exact: true }).click()
    const weekEditor = page.getByRole('dialog', { name: '주간 코디 편집' })
    const weekDays = weekEditor.getByRole('group', { name: '설정할 요일' }).getByRole('button')
    await expect(weekDays).toHaveCount(7)
    await weekDays.nth(3).click()
    await expect(weekDays.nth(3)).toHaveAttribute('aria-label', /저장된 코디 없음/)
    await screenshot('weekly-edit-empty')
    const weekGrid = weekEditor.getByRole('group', { name: '배정할 코디 목록' })
    await expect(weekGrid.locator('.planner-week-outfit-tile')).toHaveCount(3)
    await weekGrid.getByRole('button', { name: `${casual.name} 구성 보기`, exact: true }).click()
    const composition = page.getByRole('dialog', { name: casual.name, exact: true })
    await expect(composition.getByRole('region', { name: '코디 구성' }).getByRole('listitem')).toHaveCount(3)
    await screenshot('weekly-edit-composition')
    await composition.getByRole('button', { name: '목요일에 담기', exact: true }).click()
    await expect(weekDays.nth(3)).toHaveAttribute('aria-label', /저장 대기/)
    await expect(weekDays.nth(5)).toHaveAttribute('aria-pressed', 'true')
    expect(mockApi.operations).not.toContain('SetPlannerEntry')
    await screenshot('weekly-edit-draft')
    const save = weekEditor.getByRole('button', { name: '변경사항 저장', exact: true })
    await save.click()
    await expect(weekDays.nth(3)).toHaveAttribute('aria-label', /설정됨/)
    await weekDays.nth(3).click()
    await weekEditor.getByRole('button', { name: '코디 비우기', exact: true }).click()
    await expect(weekDays.nth(3)).toHaveAttribute('aria-label', /비우기 저장 대기/)
    await save.click()
    await expect(weekDays.nth(3)).toHaveAttribute('aria-label', /저장된 코디 없음/)
    await weekEditor.getByRole('button', { name: '주간 옷 설정 닫기', exact: true }).click()
    await page.getByRole('radio', { name: '월간' }).click()
    await page.goto('/plan?view=month&month=2026-12')
    const date = page.getByRole('link', { name: `${today}, ${work.name}`, exact: true })
    const monthSummary = page.getByRole('group', { name: '이달의 코디 현황' })
    // 11월 30일도 달력에 보이지만 12월의 배정·착용 집계에서는 제외한다.
    await expect(monthSummary).toContainText('코디 배정 9일')
    await expect(monthSummary).toContainText('착용 완료 1일')
    await expect(date.locator('.month-outfit-item')).toHaveCount(2)
    await expect(date).toHaveAttribute('aria-current', 'date')
    await expect(date).toHaveAttribute('data-has-outfit', 'true')
    await expect(page.getByRole('link', { name: '2026-12-01, 편안한 니트 코디, 착용 완료' }).getByRole('img', { name: '착용 완료' })).toBeVisible()
    await expect(page.getByRole('link', { name: '오늘 코디 자세히 보기' })).toBeVisible()
    await screenshot('month')
    const nav = page.getByRole('navigation', { name: viewport.width < 768 ? '모바일 주요 메뉴' : '주요 메뉴', exact: true })
    await nav.getByRole('link', { name: '옷장', exact: true }).click()
    await expect(page.locator('.closet-gallery-card')).toHaveCount(4)
    const hero = (await page.locator('.closet-gallery-card').first().boundingBox())!
    const second = (await page.locator('.closet-gallery-card').nth(1).boundingBox())!
    expect(hero.height).toBeGreaterThan(second.height)
    await screenshot('closet')
    await page.getByRole('button', { name: '왁스 코튼 재킷 옷 상세 보기' }).click()
    await expect(page.getByRole('dialog', { name: '옷 빠른 보기' })).toBeVisible()
    await screenshot('closet-focus')
    await page.getByRole('button', { name: '빠른 보기 닫기' }).click()
    await page.getByLabel('옷 카테고리').getByRole('button', { name: '상의', exact: true }).click()
    await expect(page.getByRole('group', { name: '상의 세부 종류' })).toBeVisible()
    await screenshot('closet-subcategory')
    await page.getByRole('button', { name: '큰 카테고리로 돌아가기' }).click()
    await nav.getByRole('link', { name: '코디북', exact: true }).click()
    await expect(page.getByRole('button', { name: `${work.name} 코디 상세 보기` })).toBeVisible()
    const archive = page.locator('.lookbook-archive-grid')
    await expect(archive.locator('[data-outfit-id]')).toHaveCount(3)
    await expect(archive.locator('[data-featured="true"]')).toHaveCount(0)
    const workCover = archive.locator('[data-outfit-id="editorial-work"] .lookbook-cover-visual')
    const casualCover = archive.locator('[data-outfit-id="editorial-casual"] .lookbook-cover-visual')
    await expect(workCover).toBeVisible()
    await expect(casualCover).toBeVisible()
    const workBounds = (await workCover.boundingBox())!
    const casualBounds = (await casualCover.boundingBox())!
    expect(workBounds.width).toBeCloseTo(casualBounds.width, 0)
    expect(workBounds.height).toBeGreaterThan(casualBounds.height)
    await screenshot('lookbook')
    await page.getByRole('button', { name: '화보 보기', exact: true }).click()
    const editorial = page.getByRole('region', { name: '코디북 화보' })
    await expect(editorial.locator('.lookbook-editorial-slide[data-offset="0"]')).toHaveAttribute('data-outfit-id', 'editorial-work')
    await screenshot('lookbook-editorial')
    await editorial.getByRole('button', { name: '다음 코디', exact: true }).click()
    await expect(editorial.locator('.lookbook-editorial-slide[data-offset="0"]')).toHaveAttribute('data-outfit-id', 'editorial-casual')
    await screenshot('lookbook-editorial-next')
    await page.getByRole('button', { name: '목록 보기', exact: true }).click()
    await nav.getByRole('link', { name: '설정', exact: true }).click()
    await expect(page.getByRole('link', { name: /AI 룩북 프로필/ })).toBeVisible()
    await screenshot('settings')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)
  })
}
