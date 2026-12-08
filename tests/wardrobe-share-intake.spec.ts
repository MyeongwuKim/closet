import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test, expect } from './support/fixture'
import type { Page } from '@playwright/test'
import type { ClosetNativeBridge, NativeSharedWardrobePhoto } from '../apps/web/src/native-bridge/types'

const base64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9s1gAAAABJRU5ErkJggg=='

interface ShareMockControl {
  photos: NativeSharedWardrobePhoto[]
  acknowledged: string[][]
  originalRequests: (string[] | null)[]
  metadataReads: number
  completedMetadataReads: number
  thumbnailRequests: string[][]
  reads: number
  failedAcks: number
  holdAcks: boolean
  holdReads: boolean
  holdMetadata: boolean
  failedMetadata: number
  completedReads: number
}

const sharedPhoto = (name: string, photoBase64 = base64): NativeSharedWardrobePhoto => ({
  shareId: `00000000-0000-4000-8000-${createHash('sha256').update(name).digest('hex').slice(0, 12)}`,
  base64: photoBase64, fileName: `${name}.png`, mimeType: 'image/png',
})

const shareMockStorageKey = 'mock-native-pending-photos'

interface ShareMockOptions {
  failedAcks?: number
  holdAcks?: boolean
  holdReads?: boolean
  holdMetadata?: boolean
  failedMetadata?: number
  legacy?: boolean
}

async function installShareMock(
  page: Page,
  photos: NativeSharedWardrobePhoto[],
  { failedAcks = 0, holdAcks = false, holdReads = false, holdMetadata = false, failedMetadata = 0, legacy = false }: ShareMockOptions = {},
) {
  await page.addInitScript(({ photos, failedAcks, holdAcks, holdReads, holdMetadata, failedMetadata, legacy, storageKey }) => {
    const pending = sessionStorage.getItem(storageKey)
    const control: ShareMockControl = {
      photos: pending ? JSON.parse(pending) : photos,
      failedAcks, holdAcks, holdReads, holdMetadata, failedMetadata, acknowledged: [],
      originalRequests: [], metadataReads: 0, completedMetadataReads: 0, thumbnailRequests: [],
      reads: 0, completedReads: 0,
    }
    sessionStorage.setItem(storageKey, JSON.stringify(control.photos))
    Object.assign(window, {
      shareMock: control,
      ClosetRuntimeConfig: { isNativeWebView: true, routerMode: 'hash' },
      ClosetNative: {
        ...(!legacy ? {
          async getSharedWardrobePhotoInbox(signal?: AbortSignal) {
            control.metadataReads += 1
            const snapshot = control.photos.map(({ shareId, fileName, mimeType }) => ({ shareId, fileName, mimeType }))
            while (control.holdMetadata && !signal?.aborted) {
              await new Promise((resolve) => setTimeout(resolve, 10))
            }
            control.completedMetadataReads += 1
            if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
            if (control.failedMetadata > 0) {
              control.failedMetadata -= 1
              throw new Error('mock metadata failed')
            }
            return { photos: snapshot }
          },
          async getSharedWardrobePhotoThumbnails(ids: string[], signal?: AbortSignal) {
            control.thumbnailRequests.push(ids)
            if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
            return {
              photos: control.photos.filter(({ shareId }) => ids.includes(shareId)).map(({ shareId, mimeType, base64 }) => ({
                shareId, thumbnailDataUrl: `data:${mimeType};base64,${base64}`,
              })),
            }
          },
        } : {}),
        async getSharedWardrobePhotos(onPhoto, signal, ids?: string[]) {
          control.reads += 1
          control.originalRequests.push(ids ?? null)
          const snapshot = control.photos.filter(({ shareId }) => !ids || ids.includes(shareId))
          while (control.holdReads && !signal?.aborted) {
            await new Promise((resolve) => setTimeout(resolve, 10))
          }
          control.completedReads += 1
          // 취소 후에도 원본 목록은 삭제하지 않는다.
          if (signal?.aborted) return { status: 'cancelled' }
          snapshot.forEach(onPhoto)
          return { status: 'selected', skippedCount: 0 }
        },
        async acknowledgeSharedWardrobePhotos(ids) {
          control.acknowledged.push(ids)
          while (control.holdAcks) {
            await new Promise((resolve) => setTimeout(resolve, 10))
          }
          if (control.failedAcks > 0) {
            control.failedAcks -= 1
            throw new Error('mock acknowledgement failed')
          }
          control.photos = control.photos.filter((photo) => !ids.includes(photo.shareId))
          sessionStorage.setItem(storageKey, JSON.stringify(control.photos))
        },
      } satisfies Pick<ClosetNativeBridge, 'getSharedWardrobePhotos' | 'acknowledgeSharedWardrobePhotos'>,
    })
  }, { photos, failedAcks, holdAcks, holdReads, holdMetadata, failedMetadata, legacy, storageKey: shareMockStorageKey })
}

const getShareState = (page: Page) => page.evaluate(() => (window as unknown as { shareMock: ShareMockControl }).shareMock)

async function signalSharedPhotos(page: Page, photos?: NativeSharedWardrobePhoto[]) {
  await page.evaluate(({ photos, storageKey }) => {
    const control = (window as unknown as { shareMock: ShareMockControl }).shareMock
    if (photos) {
      control.photos = photos
      sessionStorage.setItem(storageKey, JSON.stringify(photos))
    }
    window.dispatchEvent(new Event('closet:native-shared-wardrobe-photos'))
  }, { photos, storageKey: shareMockStorageKey })
}

const cropDialog = (page: Page) => page.getByRole('dialog', { name: '사진 자르기' })
const confirmation = (page: Page) => page.getByRole('dialog', { name: 'AI 분석 결과' })
const inboxDialog = (page: Page) => page.getByRole('dialog', { name: '담아둔 사진', exact: true })
const inboxEntry = (page: Page) => page.getByRole('button', { name: '확인하기', exact: true })
const analyzeButton = (page: Page, count: number) => inboxDialog(page).getByRole('button', { name: `${count}장 분석하기`, exact: true })

async function openInbox(page: Page) {
  await expect(inboxEntry(page)).toBeVisible()
  await inboxEntry(page).click()
  const inbox = inboxDialog(page)
  await expect(inbox).toBeVisible()
  await expect(page).toHaveURL(/#\/closet\/inbox(?:\?|$)/)
  return inbox
}

async function beginInboxAnalysis(page: Page, count: number) {
  const inbox = await openInbox(page)
  await expect(inbox.getByRole('checkbox')).toHaveCount(count)
  await analyzeButton(page, count).click()
  await expect(cropDialog(page)).toBeVisible()
  return cropDialog(page)
}


async function saveSinglePhoto(page: Page) {
  const result = confirmation(page)
  await result.getByRole('group', { name: '입을 계절' }).getByRole('button', { name: '봄' }).click()
  await result.getByRole('button', { name: '옷장에 추가' }).click()
  await expect(result).toHaveCount(0)
}

test('외부 공유 사진은 자르기 및 분석을 마쳐도 유지되고 옷장 저장 성공 뒤에만 원본을 정리한다', async ({ page, mockApi }) => {
  const shirt = sharedPhoto('shared-shirt')
  const coat = sharedPhoto('shared-coat')
  await installShareMock(page, [shirt, shirt, coat])
  mockApi.wardrobeItems = []

  await page.goto('/#/closet?season=spring&sharedPhotos=1')
  const initialOverflow = await page.evaluate(() => document.body.style.overflow)
  const editor = cropDialog(page)
  await expect(inboxEntry(page)).toBeVisible()
  await expect(page).toHaveURL(/#\/closet\?season=spring$/)
  await expect(editor).toHaveCount(0)
  expect((await getShareState(page)).reads).toBe(0)
  await beginInboxAnalysis(page, 2)
  await expect(editor.getByText('1 / 2')).toBeVisible()
  expect((await getShareState(page)).originalRequests).toEqual([[shirt.shareId, coat.shareId]])
  expect((await getShareState(page)).acknowledged).toEqual([])
  expect(mockApi.operations).not.toContain('ClassifyWardrobeImage')
  await signalSharedPhotos(page)
  await expect(editor.getByText('1 / 2')).toBeVisible()

  await editor.getByRole('button', { name: '이대로 분석' }).click()
  const result = page.getByRole('dialog', { name: '옷 여러 벌 등록' })
  await expect(result).toBeVisible()
  await expect.poll(() => mockApi.operations.filter((operation) => operation === 'ClassifyWardrobeImage').length).toBe(2)
  expect((await getShareState(page)).acknowledged).toEqual([])
  expect(mockApi.operations).not.toContain('CreateWardrobeItem')
  await result.getByRole('group', { name: '선택한 옷의 계절' }).getByRole('button', { name: '봄', exact: true }).click()
  await result.getByRole('button', { name: '선택한 2벌 저장' }).click()
  await expect(result).toHaveCount(0)
  await expect.poll(async () => page.evaluate(() => document.body.style.overflow)).toBe(initialOverflow)
  await expect.poll(async () => (await getShareState(page)).photos).toEqual([])
  expect((await getShareState(page)).acknowledged.flat()).toEqual([shirt.shareId, coat.shareId])
  expect(mockApi.wardrobeItems.map((item) => item.registrationRequestId).sort()).toEqual([shirt.shareId, coat.shareId].sort())
})

test('일괄 등록은 저장 성공한 공유 원본만 정리하고 실패한 원본을 남겨 재시도한다', async ({ page, mockApi }) => {
  const shirt = sharedPhoto('partial-shirt')
  const coat = sharedPhoto('partial-coat')
  await installShareMock(page, [shirt, coat])
  mockApi.wardrobeItems = []
  let failShirt = true
  await page.route('**/graphql', async (route) => {
    const { query, variables } = route.request().postDataJSON()
    if (query.includes('mutation CreateWardrobeItem') && variables.input.registrationRequestId === shirt.shareId && failShirt) {
      await route.fulfill({ json: { data: null, errors: [{ message: '공유 사진 저장 실패', extensions: { code: 'WARDROBE_CREATE_FAILED' } }] } })
      return
    }
    await route.fallback()
  })
  await page.goto('/#/closet')
  await (await beginInboxAnalysis(page, 2)).getByRole('button', { name: '이대로 분석' }).click()
  const result = page.getByRole('dialog', { name: '옷 여러 벌 등록' })
  await expect(result.getByRole('textbox', { name: '아이템 이름' })).toHaveCount(2)
  await result.getByRole('group', { name: '선택한 옷의 계절' }).getByRole('button', { name: '봄', exact: true }).click()
  await result.getByRole('button', { name: '선택한 2벌 저장' }).click()
  await expect(result.getByRole('alert')).toContainText('공유 사진 저장 실패')
  await expect.poll(async () => (await getShareState(page)).photos.map((photo) => photo.shareId)).toEqual([shirt.shareId])
  expect((await getShareState(page)).acknowledged.flat()).toEqual([coat.shareId])
  failShirt = false
  await result.getByRole('button', { name: '선택한 1벌 저장' }).click()
  await expect(result).toHaveCount(0)
  await expect.poll(async () => (await getShareState(page)).photos).toEqual([])
  expect(mockApi.wardrobeItems.map((item) => item.registrationRequestId).sort()).toEqual([shirt.shareId, coat.shareId].sort())
})

test('기존 사진 추가 창을 유지하고 공유 편집·등록을 취소한 사진은 재진입 때 다시 불러온다', async ({ page, mockApi }) => {
  await installShareMock(page, [])
  await page.goto('/#/closet')
  await expect.poll(async () => (await getShareState(page)).metadataReads).toBeGreaterThan(0)
  await page.getByRole('button', { name: '옷장에 옷 추가' }).click()
  const source = page.getByRole('dialog', { name: '옷 사진 추가' })
  const editor = cropDialog(page)
  await expect(source).toBeVisible()

  await signalSharedPhotos(page, [sharedPhoto('screenshot')])
  await expect(source).toBeVisible()
  await expect(editor).toHaveCount(0)
  await source.getByRole('button', { name: '취소', exact: true }).click()
  await expect(editor).toHaveCount(0)
  const initialOverflow = await page.evaluate(() => document.body.style.overflow)
  await beginInboxAnalysis(page, 1)
  await editor.getByRole('button', { name: '취소', exact: true }).click()
  await expect(editor).toHaveCount(0)
  await expect(inboxDialog(page)).toBeVisible()
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden')
  await expect(inboxDialog(page).getByRole('checkbox', { name: 'screenshot.png' })).toBeChecked()
  await inboxDialog(page).getByRole('button', { name: '수집함 닫기' }).click()
  await expect(inboxEntry(page)).toBeVisible()
  await expect.poll(async () => page.evaluate(() => document.body.style.overflow)).toBe(initialOverflow)
  expect((await getShareState(page)).acknowledged).toEqual([])
  expect(mockApi.operations).not.toContain('ClassifyWardrobeImage')

  await page.evaluate(() => { location.hash = '/plan' })
  await expect(page).toHaveURL(/#\/plan$/)
  await page.evaluate(() => { location.hash = '/closet' })
  await beginInboxAnalysis(page, 1)
  await editor.getByRole('button', { name: '이대로 분석' }).click()
  const result = confirmation(page)
  await expect(result).toBeVisible()
  expect((await getShareState(page)).acknowledged).toEqual([])
  await result.getByRole('button', { name: '옷 추가 취소' }).click()
  await expect(result).toHaveCount(0)
  await signalSharedPhotos(page)
  await expect(editor).toHaveCount(0)
  expect((await getShareState(page)).acknowledged).toEqual([])
  expect((await getShareState(page)).photos).toHaveLength(1)
})

test('네이티브 정리 응답이 실패해도 저장한 공유 사진을 중복 분석하지 않는다', async ({ page, mockApi }) => {
  const shirt = sharedPhoto('shared-shirt')
  await installShareMock(page, [shirt], { failedAcks: 1 })
  mockApi.wardrobeItems = []
  await page.goto('/#/closet')
  const editor = await beginInboxAnalysis(page, 1)
  await editor.getByRole('button', { name: '이대로 분석' }).click()
  await expect(confirmation(page)).toBeVisible()
  expect((await getShareState(page)).acknowledged).toEqual([])
  await saveSinglePhoto(page)
  await expect.poll(async () => (await getShareState(page)).acknowledged.length).toBe(1)

  await signalSharedPhotos(page)
  await expect.poll(async () => (await getShareState(page)).photos).toEqual([])
  expect(mockApi.operations.filter((operation) => operation === 'ClassifyWardrobeImage')).toHaveLength(1)
  expect(mockApi.wardrobeItems).toHaveLength(1)
  await expect(editor).toHaveCount(0)
})

test('미저장 사진은 WebView를 다시 시작해도 되살아나고 저장 요청 ID를 재사용한다', async ({ page, mockApi }) => {
  const shirt = sharedPhoto('durable-shirt')
  await installShareMock(page, [shirt], { failedAcks: 1 })
  mockApi.wardrobeItems = []
  await page.goto('/#/closet')
  const editor = await beginInboxAnalysis(page, 1)
  await editor.getByRole('button', { name: '이대로 분석' }).click()
  await expect(confirmation(page)).toBeVisible()
  expect((await getShareState(page)).acknowledged).toEqual([])

  // 기존 등록 초안은 사라져도 네이티브 공유 원본은 남는다.
  await page.reload()
  await expect(editor).toHaveCount(0)
  await beginInboxAnalysis(page, 1)
  await editor.getByRole('button', { name: '이대로 분석' }).click()
  await saveSinglePhoto(page)
  await expect.poll(async () => (await getShareState(page)).photos).toHaveLength(1)
  expect(mockApi.wardrobeItems).toHaveLength(1)

  // 서버 저장 후 네이티브 정리만 실패한 경우에도 같은 등록 키로 저장해 중복 옷을 만들지 않는다.
  await page.reload()
  await expect(editor).toHaveCount(0)
  await beginInboxAnalysis(page, 1)
  await editor.getByRole('button', { name: '이대로 분석' }).click()
  await saveSinglePhoto(page)
  expect(mockApi.wardrobeItems).toHaveLength(1)
  expect(mockApi.wardrobeItems[0].registrationRequestId).toBe(shirt.shareId)
})

test('분석 오류가 난 공유 원본은 실패 목록에서 재시도할 수 있고 원본을 지우지 않는다', async ({ page, mockApi }) => {
  const shirt = sharedPhoto('rejected-shirt')
  await installShareMock(page, [shirt])
  mockApi.classificationFailureMessage = '사람이 있는 사진은 분석할 수 없어요.'
  mockApi.classificationFailureCode = 'PERSON_DETECTED'
  await page.goto('/#/closet')
  await (await beginInboxAnalysis(page, 1)).getByRole('button', { name: '이대로 분석' }).click()
  const failed = page.getByRole('dialog', { name: '사진을 처리하지 못했어요' })
  await expect(failed).toBeVisible()
  expect((await getShareState(page)).acknowledged).toEqual([])
  expect((await getShareState(page)).photos).toHaveLength(1)
  mockApi.classificationFailureMessage = null
  mockApi.classificationFailureCode = null
  await failed.getByRole('button', { name: 'rejected-shirt.png 다시 시도' }).click()
  await expect(confirmation(page)).toBeVisible()
  expect((await getShareState(page)).acknowledged).toEqual([])
})

test('수집함에서 삭제할 사진을 선택하고 명시적으로 확인한 경우에만 해당 원본을 정리한다', async ({ page, mockApi }) => {
  const shirt = sharedPhoto('discard-shirt')
  const coat = sharedPhoto('keep-coat')
  await installShareMock(page, [shirt, coat])
  await page.goto('/#/closet')
  const inbox = await openInbox(page)
  await expect(inbox.getByRole('checkbox', { name: 'discard-shirt.png' })).toBeChecked()
  await inbox.getByRole('checkbox', { name: 'keep-coat.png' }).locator('..').click()
  await expect(inbox.getByRole('checkbox', { name: 'keep-coat.png' })).not.toBeChecked()
  const remove = inbox.getByRole('button', { name: '삭제', exact: true })
  await remove.click()
  const confirm = page.getByRole('alertdialog', { name: '공유 사진을 지울까요?' })
  await expect(confirm).toBeVisible()
  await confirm.getByRole('button', { name: '취소', exact: true }).click()
  expect((await getShareState(page)).acknowledged).toEqual([])
  await remove.click()
  await confirm.getByRole('button', { name: '공유 원본 지우기' }).click()
  await expect(confirm).toHaveCount(0)
  await expect.poll(async () => (await getShareState(page)).photos.map(({ shareId }) => shareId)).toEqual([coat.shareId])
  expect((await getShareState(page)).acknowledged).toEqual([[shirt.shareId]])
  expect((await getShareState(page)).reads).toBe(0)
  expect(mockApi.operations).not.toContain('ClassifyWardrobeImage')
  expect(mockApi.operations).not.toContain('CreateWardrobeItem')
})

test('대기 사진을 읽는 동안 받은 새 공유 신호도 놓치지 않는다', async ({ page, mockApi }) => {
  await installShareMock(page, [], { holdMetadata: true })
  await page.goto('/#/closet')
  await expect.poll(async () => (await getShareState(page)).metadataReads).toBeGreaterThan(0)

  await signalSharedPhotos(page, [sharedPhoto('new-screenshot')])
  await page.evaluate(() => {
    (window as unknown as { shareMock: ShareMockControl }).shareMock.holdMetadata = false
  })
  await expect(inboxEntry(page)).toBeVisible()
  await expect(cropDialog(page)).toHaveCount(0)
  expect((await getShareState(page)).reads).toBe(0)
  expect(mockApi.operations).not.toContain('ClassifyWardrobeImage')
})

test('다른 화면에서 편집 중인 공유 요청은 옷장에서 확인하라는 안내를 표시하고 기존 경로를 유지한다', async ({ page, mockApi }) => {
  await installShareMock(page, [])
  await page.goto('/#/lookbook/new')
  await expect(page).toHaveURL(/#\/lookbook\/new$/)
  // 네이티브는 이 편집 경로에서 이동하지 않고 같은 공유 이벤트를 보낸다.
  await signalSharedPhotos(page, [sharedPhoto('composer-share')])
  await expect(page.getByText('공유한 사진은 옷장에서 확인할 수 있어요.', { exact: true })).toBeVisible()
  await expect(page).toHaveURL(/#\/lookbook\/new$/)
  await expect(cropDialog(page)).toHaveCount(0)
  expect(mockApi.operations).not.toContain('ClassifyWardrobeImage')
})

test('공유 파일을 읽는 동안 로그인 세션이 변경되면 이전 응답을 표시하거나 접수하지 않는다', async ({ page, mockApi }) => {
  await installShareMock(page, [sharedPhoto('account-switch')], { holdMetadata: true })
  await page.goto('/#/closet')
  await expect.poll(async () => (await getShareState(page)).metadataReads).toBeGreaterThan(0)
  await page.evaluate(() => {
    window.localStorage.setItem('closet-test-access-token', 'different-e2e-account')
    window.dispatchEvent(new StorageEvent('storage', { key: 'closet-test-access-token' }))
    const control = (window as unknown as { shareMock: ShareMockControl }).shareMock
    control.holdMetadata = false
  })
  await expect.poll(async () => (await getShareState(page)).completedMetadataReads).toBeGreaterThan(0)
  await expect(cropDialog(page)).toHaveCount(0)
  expect((await getShareState(page)).acknowledged).toEqual([])
  expect(mockApi.operations).not.toContain('ClassifyWardrobeImage')
})

test.describe('로그인 전에는 공유 사진을 접수하지 않는다', () => {
  test.use({ seedMockSession: false })
  test('로그인 하지 않은 공유 요청은 로그인 화면으로 이동하며 원본을 보관한다', async ({ page, mockApi }) => {
    await installShareMock(page, [sharedPhoto('shared-shirt')])
    await page.goto('/#/closet?sharedPhotos=1')
    await expect(page).toHaveURL(/#\/login/)
    const control = await getShareState(page)
    expect(control.metadataReads).toBe(0)
    expect(control.reads).toBe(0)
    expect(control.thumbnailRequests).toEqual([])
    expect(control.acknowledged).toEqual([])
    expect(mockApi.operations).not.toContain('ClassifyWardrobeImage')
  })
})

test('전체 선택과 해제 후 선택한 사진만 원본을 읽고 저장하지 않은 사진은 수집함에 남긴다', async ({ page, mockApi }) => {
  const shirt = sharedPhoto('selected-shirt')
  const coat = sharedPhoto('not-selected-coat')
  await installShareMock(page, [shirt, coat])
  mockApi.wardrobeItems = []
  await page.goto('/#/closet?q=셔츠')
  const inbox = await openInbox(page)
  await expect(inbox.getByRole('checkbox', { name: 'selected-shirt.png' })).toBeChecked()
  await expect(inbox.getByRole('checkbox', { name: 'not-selected-coat.png' })).toBeChecked()
  await inbox.getByRole('button', { name: '전체 해제', exact: true }).click()
  await expect(inbox.getByRole('checkbox', { name: 'selected-shirt.png' })).not.toBeChecked()
  await expect(inbox.getByRole('checkbox', { name: 'not-selected-coat.png' })).not.toBeChecked()
  await expect(analyzeButton(page, 0)).toBeDisabled()
  await inbox.getByRole('button', { name: '전체 선택', exact: true }).click()
  await inbox.getByRole('checkbox', { name: 'not-selected-coat.png' }).press('Space')
  await expect(inbox.getByRole('checkbox', { name: 'not-selected-coat.png' })).not.toBeChecked()
  expect((await getShareState(page)).originalRequests).toEqual([])
  await analyzeButton(page, 1).click()
  await expect(cropDialog(page)).toBeVisible()
  expect((await getShareState(page)).originalRequests).toEqual([[shirt.shareId]])
  expect(mockApi.operations).not.toContain('ClassifyWardrobeImage')
  await cropDialog(page).getByRole('button', { name: '이대로 분석' }).click()
  await expect(confirmation(page)).toBeVisible()
  expect((await getShareState(page)).acknowledged).toEqual([])
  await saveSinglePhoto(page)
  await expect.poll(async () => (await getShareState(page)).photos.map(({ shareId }) => shareId)).toEqual([coat.shareId])
  await expect(page).toHaveURL(/#\/closet\?q=/)
  const remainingInbox = await openInbox(page)
  await expect(remainingInbox.getByRole('checkbox', { name: 'not-selected-coat.png' })).toBeChecked()
  await expect(remainingInbox.getByRole('checkbox', { name: 'selected-shirt.png' })).toHaveCount(0)
  expect(mockApi.operations.filter((operation) => operation === 'ClassifyWardrobeImage')).toHaveLength(1)
  expect(mockApi.wardrobeItems[0].registrationRequestId).toBe(shirt.shareId)
})

for (const width of [390, 1440]) {
  test(`${width}px: 옷장 안내는 최대 세 장을 가볍게 보여주고 수집함에서도 분석을 자동 실행하지 않는다`, async ({ page, mockApi }, testInfo) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    const thumbnail = readFileSync('tests/support/mock-shirt.png').toString('base64')
    const photos = Array.from({ length: 5 }, (_, index) => {
      const photo = sharedPhoto(`shared-${index + 1}`, thumbnail)
      return { ...photo, fileName: `shared-${photo.shareId}.png` }
    })
    await installShareMock(page, photos)
    mockApi.wardrobeItems = []
    await page.goto('/#/closet')
    await expect(inboxEntry(page)).toBeVisible()
    await expect(page.getByText('담아둔 사진이 5장 있어요', { exact: true })).toBeVisible()
    await expect.poll(async () => (await getShareState(page)).thumbnailRequests.flat().length).toBeGreaterThanOrEqual(3)
    const { thumbnailRequests, originalRequests } = await getShareState(page)
    expect(new Set(thumbnailRequests.flat())).toEqual(new Set(photos.slice(0, 3).map(({ shareId }) => shareId)))
    expect(originalRequests).toEqual([])
    const bannerImages = page.getByRole('region', { name: '공유 사진 수집함' }).locator('img')
    await expect(bannerImages).toHaveCount(3)
    await expect.poll(async () => bannerImages.evaluateAll((images) => images.every((image) => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true)
    await expect(cropDialog(page)).toHaveCount(0)
    expect(mockApi.operations).not.toContain('ClassifyWardrobeImage')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath(`inbox-banner-${width}.png`), animations: 'disabled' })

    const inbox = await openInbox(page)
    await expect(inbox.getByRole('checkbox')).toHaveCount(5)
    await expect(inbox.getByRole('checkbox', { name: '사진 1', exact: true })).toBeChecked()
    await expect(inbox.getByText('사진 1', { exact: true })).toBeVisible()
    await expect(inbox.getByText(photos[0].fileName, { exact: true })).toHaveCount(0)
    await expect(inbox.getByRole('checkbox', { name: photos[0].fileName, exact: true })).toHaveCount(0)
    await expect(analyzeButton(page, 5)).toBeEnabled()
    await expect.poll(async () => new Set((await getShareState(page)).thumbnailRequests.flat()).size).toBe(5)
    await expect(inbox.locator('img')).toHaveCount(5)
    await expect.poll(async () => inbox.locator('img').evaluateAll((images) => images.every((image) => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true)
    expect((await getShareState(page)).originalRequests).toEqual([])
    expect(mockApi.operations).not.toContain('ClassifyWardrobeImage')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath(`inbox-page-${width}.png`), animations: 'disabled' })
  })
}

test('메타데이터 읽기에 실패해도 사진이 없다는 안내로 잘못 대체하지 않고 다시 조회한다', async ({ page, mockApi }) => {
  const shirt = sharedPhoto('metadata-retry')
  await installShareMock(page, [shirt], { failedMetadata: 1 })
  await page.goto('/#/closet/inbox')
  const inbox = inboxDialog(page)
  await expect(inbox.getByRole('alert')).toBeVisible()
  await expect(inbox.getByText('담아둔 사진이 없어요', { exact: true })).toHaveCount(0)
  await expect(inbox.getByRole('heading', { name: '아직 옷장에 등록하지 않은 사진 0장', exact: true })).toHaveCount(0)
  expect((await getShareState(page)).originalRequests).toEqual([])
  await inbox.getByRole('button', { name: '다시 시도', exact: true }).click()
  await expect(inbox.getByRole('checkbox', { name: 'metadata-retry.png' })).toBeChecked()
  expect((await getShareState(page)).reads).toBe(0)
  expect(mockApi.operations).not.toContain('ClassifyWardrobeImage')
})

test('구형 공유 브리지는 명시적으로 수집함을 열기 전까지 원본을 읽지 않는다', async ({ page, mockApi }) => {
  const shirt = sharedPhoto('legacy-share')
  await installShareMock(page, [shirt], { legacy: true })
  mockApi.wardrobeItems = []
  await page.goto('/#/closet?sharedPhotos=1')
  await expect(inboxEntry(page)).toBeVisible()
  expect((await getShareState(page)).reads).toBe(0)
  expect(mockApi.operations).not.toContain('ClassifyWardrobeImage')
  const inbox = await openInbox(page)
  await expect(inbox.getByRole('checkbox', { name: 'legacy-share.png' })).toBeChecked()
  expect((await getShareState(page)).reads).toBeGreaterThan(0)
  await expect(cropDialog(page)).toHaveCount(0)
  expect(mockApi.operations).not.toContain('ClassifyWardrobeImage')
  await analyzeButton(page, 1).click()
  await expect(cropDialog(page)).toBeVisible()
  expect(mockApi.operations).not.toContain('ClassifyWardrobeImage')
})

test('공유 기능이 없는 브라우저는 수집 안내와 자동 팝업을 표시하지 않는다', async ({ page, mockApi }) => {
  await page.goto('/closet')
  await expect(page.getByRole('button', { name: '옷장에 옷 추가' })).toBeVisible()
  await expect(inboxEntry(page)).toHaveCount(0)
  await expect(cropDialog(page)).toHaveCount(0)
  expect(mockApi.operations).not.toContain('ClassifyWardrobeImage')
})

test('잘못된 공유 ID는 수집함에서 선택 대상으로 만들지 않는다', async ({ page, mockApi }) => {
  const valid = sharedPhoto('valid-shirt')
  const malformed = { ...sharedPhoto('invalid-share'), shareId: '../not-an-id' }
  await installShareMock(page, [valid, valid, malformed])
  await page.goto('/#/closet')
  const inbox = await openInbox(page)
  await expect(inbox.getByRole('checkbox')).toHaveCount(1)
  await expect(inbox.getByRole('checkbox', { name: 'invalid-share.png' })).toHaveCount(0)
  await analyzeButton(page, 1).click()
  await expect(cropDialog(page)).toBeVisible()
  expect((await getShareState(page)).originalRequests).toEqual([[valid.shareId]])
  expect((await getShareState(page)).acknowledged).toEqual([])
  expect(mockApi.operations).not.toContain('ClassifyWardrobeImage')
})

test('선택한 원본을 읽는 중 로그인 정보가 바뀌면 자르기와 분석을 시작하지 않는다', async ({ page, mockApi }) => {
  const shirt = sharedPhoto('read-account-switch')
  await installShareMock(page, [shirt], { holdReads: true })
  await page.goto('/#/closet')
  await openInbox(page)
  await analyzeButton(page, 1).click()
  await expect.poll(async () => (await getShareState(page)).reads).toBeGreaterThan(0)
  await page.evaluate(() => {
    window.localStorage.setItem('closet-test-access-token', 'different-e2e-account')
    window.dispatchEvent(new StorageEvent('storage', { key: 'closet-test-access-token' }))
    const control = (window as unknown as { shareMock: ShareMockControl }).shareMock
    control.holdReads = false
  })
  await expect.poll(async () => (await getShareState(page)).completedReads).toBeGreaterThan(0)
  await expect(cropDialog(page)).toHaveCount(0)
  expect((await getShareState(page)).acknowledged).toEqual([])
  expect(mockApi.operations).not.toContain('ClassifyWardrobeImage')
})

test('삭제 확인 중 로그인 정보가 바뀌면 이전 확인창을 닫고 원본을 유지한다', async ({ page, mockApi }) => {
  const shirt = sharedPhoto('delete-account-switch')
  await installShareMock(page, [shirt])
  await page.goto('/#/closet')
  const inbox = await openInbox(page)
  await inbox.getByRole('button', { name: '삭제', exact: true }).click()
  const confirm = page.getByRole('alertdialog', { name: '공유 사진을 지울까요?' })
  await expect(confirm).toBeVisible()
  await page.evaluate(() => {
    window.localStorage.setItem('closet-test-access-token', 'different-e2e-account')
    window.dispatchEvent(new StorageEvent('storage', { key: 'closet-test-access-token' }))
  })
  await expect(confirm).toHaveCount(0)
  expect((await getShareState(page)).acknowledged).toEqual([])
  expect((await getShareState(page)).photos).toHaveLength(1)
  await inbox.getByRole('button', { name: '수집함 닫기' }).click()
  await expect(page).toHaveURL(/#\/closet$/)
  expect(mockApi.operations).not.toContain('ClassifyWardrobeImage')
})

test('이미 확인한 삭제의 응답을 기다리는 중 계정이 바뀌어도 새 수집함을 닫을 수 있다', async ({ page, mockApi }) => {
  const shirt = sharedPhoto('delete-ack-account-switch')
  await installShareMock(page, [shirt], { holdAcks: true })
  await page.goto('/#/closet')
  const inbox = await openInbox(page)
  await inbox.getByRole('button', { name: '삭제', exact: true }).click()
  const confirm = page.getByRole('alertdialog', { name: '공유 사진을 지울까요?' })
  await confirm.getByRole('button', { name: '공유 원본 지우기' }).click()
  await expect.poll(async () => (await getShareState(page)).acknowledged).toEqual([[shirt.shareId]])
  await page.evaluate(() => {
    window.localStorage.setItem('closet-test-access-token', 'different-e2e-account')
    window.dispatchEvent(new StorageEvent('storage', { key: 'closet-test-access-token' }))
    const control = (window as unknown as { shareMock: ShareMockControl }).shareMock
    control.holdAcks = false
  })
  await expect(confirm).toHaveCount(0)
  await inbox.getByRole('button', { name: '수집함 닫기' }).click()
  await expect(page).toHaveURL(/#\/closet$/)
  expect((await getShareState(page)).acknowledged).toEqual([[shirt.shareId]])
  expect(mockApi.operations).not.toContain('ClassifyWardrobeImage')
})

test('명시적인 삭제의 정리 요청이 실패해도 원본을 보존하고 다시 시도하여 제거한다', async ({ page, mockApi }) => {
  const shirt = sharedPhoto('delete-ack-retry')
  await installShareMock(page, [shirt], { failedAcks: 1 })
  await page.goto('/#/closet')
  const inbox = await openInbox(page)
  await inbox.getByRole('button', { name: '삭제', exact: true }).click()
  const confirm = page.getByRole('alertdialog', { name: '공유 사진을 지울까요?' })
  await confirm.getByRole('button', { name: '공유 원본 지우기' }).click()
  const error = inbox.getByRole('alert')
  await expect(error).toContainText('공유 원본을 지우지 못했어요.')
  expect((await getShareState(page)).photos).toHaveLength(1)
  expect((await getShareState(page)).acknowledged).toEqual([[shirt.shareId]])
  await error.getByRole('button', { name: '다시 시도', exact: true }).click()
  await expect.poll(async () => (await getShareState(page)).photos).toEqual([])
  expect((await getShareState(page)).acknowledged).toEqual([[shirt.shareId], [shirt.shareId]])
  await expect(inbox.getByText('담아둔 사진이 없어요', { exact: true })).toBeVisible()
  expect((await getShareState(page)).reads).toBe(0)
  expect(mockApi.operations).not.toContain('ClassifyWardrobeImage')
})

test('네이티브 수집함은 이전 방문 기록으로 이동할 수 없어도 옷장으로 닫힌다', async ({ page, mockApi }) => {
  const shirt = sharedPhoto('no-history-back')
  await installShareMock(page, [shirt])
  await page.goto('/#/closet?season=spring')
  const inbox = await openInbox(page)
  // WebView에서 방문 기록 이동이 전달되지 않는 조건을 모의한다.
  await page.evaluate(() => { window.history.go = () => {} })
  await inbox.getByRole('button', { name: '수집함 닫기' }).click()
  await expect(page).toHaveURL(/#\/closet\?season=spring$/)
  await expect(inbox).toHaveCount(0)
  expect((await getShareState(page)).acknowledged).toEqual([])
  expect(mockApi.operations).not.toContain('ClassifyWardrobeImage')
})

test('네이티브 수집함 분석은 방문 기록 이동 없이도 자르기를 닫고 등록 결과를 표시한다', async ({ page, mockApi }) => {
  const shirt = sharedPhoto('no-history-analysis')
  await installShareMock(page, [shirt])
  mockApi.wardrobeItems = []
  await page.goto('/#/closet?season=spring')
  const editor = await beginInboxAnalysis(page, 1)
  await page.evaluate(() => { window.history.go = () => {} })
  await editor.getByRole('button', { name: '이대로 분석' }).click()
  await expect(page).toHaveURL(/#\/closet\?season=spring$/)
  await expect(editor).toHaveCount(0)
  await expect(confirmation(page)).toBeVisible()
  expect((await getShareState(page)).acknowledged).toEqual([])
  expect(mockApi.operations.filter((operation) => operation === 'ClassifyWardrobeImage')).toHaveLength(1)
})
