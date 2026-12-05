import { requireOptionalNativeModule } from 'expo'
import { File } from 'expo-file-system'
import { postNativeBridgeResponse } from './responses'
import { collectSharedWardrobePhotoThumbnails, getSharedWardrobePhotoMetadata, selectSharedWardrobePhotoFiles, type SharedWardrobePhoto } from './sharedWardrobePhotoTransfer'
import type { NativeAcknowledgeSharedWardrobePhotosRequest, NativeGetSharedWardrobePhotosRequest, NativeGetSharedWardrobePhotoInboxRequest, NativeGetSharedWardrobePhotoThumbnailsRequest, WebViewRef } from './types'

interface WardrobeShareModule {
  listSharedWardrobePhotos(): Promise<SharedWardrobePhoto[]>
  getSharedWardrobePhotoThumbnail?(id: string): Promise<string | null>
  acknowledgeSharedWardrobePhotos(ids: string[]): Promise<void>
}

const nativeModule = requireOptionalNativeModule<WardrobeShareModule>('WardrobeShare')
export const supportsSharedWardrobePhotos = Boolean(nativeModule)
export const supportsSharedWardrobePhotoInbox = typeof nativeModule?.getSharedWardrobePhotoThumbnail === 'function'
const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

/** 공유 확장·수신기가 보관한 로컬 사진만 조회한다. 웹에서 전달받은 파일 경로는 읽지 않는다. */
export async function listSharedWardrobePhotos() {
  return await nativeModule?.listSharedWardrobePhotos() ?? []
}

/** 대기함의 목록과 개수만 반환한다. 이 시점에는 이미지 데이터나 원본 경로를 읽지 않는다. */
export async function handleNativeGetSharedWardrobePhotoInbox(
  request: NativeGetSharedWardrobePhotoInboxRequest,
  webViewRef: WebViewRef,
) {
  try {
    if (!supportsSharedWardrobePhotoInbox) throw new Error('수집함을 지원하지 않는 앱이에요.')
    const photos = getSharedWardrobePhotoMetadata(await listSharedWardrobePhotos())
    postNativeBridgeResponse(webViewRef, request.id, { ok: true, data: { photos } })
  } catch {
    postNativeBridgeResponse(webViewRef, request.id, { ok: false, error: '담아둔 사진을 불러오지 못했어요.' })
  }
}

/** 요청한 ID의 축소 미리보기만 조회한다. 실패한 사진은 원본을 남겨 두고 선택 화면에서 대체 표시한다. */
export async function handleNativeGetSharedWardrobePhotoThumbnails(
  request: NativeGetSharedWardrobePhotoThumbnailsRequest,
  webViewRef: WebViewRef,
) {
  try {
    if (!nativeModule?.getSharedWardrobePhotoThumbnail) throw new Error('수집함을 지원하지 않는 앱이에요.')
    const photos = await collectSharedWardrobePhotoThumbnails(
      await listSharedWardrobePhotos(),
      request.ids,
      id => nativeModule.getSharedWardrobePhotoThumbnail!(id),
    )
    postNativeBridgeResponse(webViewRef, request.id, { ok: true, data: { photos } })
  } catch {
    postNativeBridgeResponse(webViewRef, request.id, { ok: false, error: '사진 미리보기를 불러오지 못했어요.' })
  }
}

/** 분석할 때 선택한 원본만 한 장씩 WebView에 전달한다. 확인 전에는 원본을 삭제하지 않는다. */
export async function handleNativeGetSharedWardrobePhotos(
  request: NativeGetSharedWardrobePhotosRequest,
  webViewRef: WebViewRef,
) {
  try {
    if (!nativeModule) throw new Error('공유 사진 수신을 지원하지 않는 앱이에요.')
    const selection = selectSharedWardrobePhotoFiles(await listSharedWardrobePhotos(), request.ids)
    let skippedCount = selection.skippedCount
    for (const photo of selection.photos) {
      try {
        const file = new File(photo.uri)
        if (!MIME_TYPES.has(photo.mimeType) || file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
          skippedCount += 1
          continue
        }
        const base64 = await file.base64()
        postNativeBridgeResponse(webViewRef, request.id, {
          ok: true, partial: true,
          data: { shareId: photo.id, base64, mimeType: photo.mimeType, fileName: photo.fileName },
        })
      } catch {
        // 일시 읽기 실패는 삭제하지 않고 이후 다시 받을 수 있게 둔다.
        skippedCount += 1
      }
    }
    postNativeBridgeResponse(webViewRef, request.id, { ok: true, data: { status: 'selected', skippedCount } })
  } catch {
    postNativeBridgeResponse(webViewRef, request.id, { ok: false, error: '공유한 사진을 불러오지 못했어요.' })
  }
}

/** 실제 옷장 저장 성공 또는 사용자가 원본 삭제를 확인한 공유 ID만 정리한다. */
export async function handleNativeAcknowledgeSharedWardrobePhotos(
  request: NativeAcknowledgeSharedWardrobePhotosRequest,
  webViewRef: WebViewRef,
) {
  try {
    if (!nativeModule) throw new Error('공유 사진 수신을 지원하지 않는 앱이에요.')
    await nativeModule.acknowledgeSharedWardrobePhotos(request.ids)
    postNativeBridgeResponse(webViewRef, request.id, { ok: true, data: null })
  } catch {
    postNativeBridgeResponse(webViewRef, request.id, { ok: false, error: '공유 사진을 정리하지 못했어요.' })
  }
}
