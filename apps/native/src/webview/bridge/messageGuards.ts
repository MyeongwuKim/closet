import type {
  NativeAppInfoRequest,
  NativeRewardedAdRequest,
  NativeAdPrivacyRequest,
  NativeAuthSessionRequest,
  NativeBridgeReadyMessage,
  NativeBridgeRequest,
  NativeCancelGraphqlRequest,
  NativeCaptureWardrobePhotoRequest,
  NativeSelectWardrobePhotosRequest,
  NativeGetSharedWardrobePhotosRequest,
  NativeGetSharedWardrobePhotoInboxRequest,
  NativeGetSharedWardrobePhotoThumbnailsRequest,
  NativeAcknowledgeSharedWardrobePhotosRequest,
  NativeCurrentLocationRequest,
  NativeGraphqlRequest,
  NativeOpenAppSettingsRequest,
  NativeOpenExternalUrlRequest,
  NativeRequestPermissionRequest,
  NativeWebAppReadyMessage,
  NativeWardrobeCutoutRequest,
} from './types'

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object'
}

function hasRequestId(value: Record<string, unknown>) {
  return typeof value.id === 'string' && value.id.length > 0
}

const MAX_WARDROBE_BASE64_LENGTH = Math.ceil((10 * 1024 * 1024) / 3) * 4

/** 파일 경로 없이 등록 한도 이내의 사진 데이터만 Vision 모듈에 전달한다. */
export function isNativeWardrobeCutoutRequest(value: unknown): value is NativeWardrobeCutoutRequest {
  return isRecord(value) && value.type === 'closet:native-wardrobe-cutout' && hasRequestId(value)
    && typeof value.imageBase64 === 'string' && value.imageBase64.length > 0
    && value.imageBase64.length <= MAX_WARDROBE_BASE64_LENGTH
    && value.imageBase64.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(value.imageBase64)
}

/** 광고 설정이나 URL은 받지 않고 서버가 발급한 세션 번호만 허용한다. */
export function isNativeRewardedAdRequest(value: unknown): value is NativeRewardedAdRequest {
  return isRecord(value) && value.type === 'closet:native-rewarded-ad' && hasRequestId(value) && typeof value.sessionId === 'string' && /^[\w-]{8,100}$/.test(value.sessionId)
}

export function isNativeAdPrivacyRequest(value: unknown): value is NativeAdPrivacyRequest {
  return isRecord(value) && value.type === 'closet:native-ad-privacy' && hasRequestId(value)
}

export function isNativeBridgeReadyMessage(
  value: unknown,
): value is NativeBridgeReadyMessage {
  return isRecord(value) && value.type === 'closet:native-bridge-ready'
}

export function isNativeWebAppReadyMessage(
  value: unknown,
): value is NativeWebAppReadyMessage {
  return isRecord(value) && value.type === 'closet:web-app-ready'
}

export function isNativeAppInfoRequest(
  value: unknown,
): value is NativeAppInfoRequest {
  return (
    isRecord(value) &&
    value.type === 'closet:native-app-info' &&
    hasRequestId(value)
  )
}

export function isNativeOpenExternalUrlRequest(
  value: unknown,
): value is NativeOpenExternalUrlRequest {
  return (
    isRecord(value) &&
    value.type === 'closet:native-open-external-url' &&
    hasRequestId(value) &&
    typeof value.url === 'string' &&
    value.url.length > 0
  )
}

export function isNativeOpenAppSettingsRequest(
  value: unknown,
): value is NativeOpenAppSettingsRequest {
  return (
    isRecord(value) &&
    value.type === 'closet:native-open-app-settings' &&
    hasRequestId(value)
  )
}

export function isNativeRequestPermissionRequest(
  value: unknown,
): value is NativeRequestPermissionRequest {
  return (
    isRecord(value) &&
    value.type === 'closet:native-request-permission' &&
    hasRequestId(value) &&
    (value.permission === 'notifications' || value.permission === 'location')
  )
}

export function isNativeCurrentLocationRequest(
  value: unknown,
): value is NativeCurrentLocationRequest {
  return (
    isRecord(value) &&
    value.type === 'closet:native-current-location' &&
    hasRequestId(value)
  )
}

export function isNativeCaptureWardrobePhotoRequest(
  value: unknown,
): value is NativeCaptureWardrobePhotoRequest {
  return (
    isRecord(value) &&
    value.type === 'closet:native-capture-wardrobe-photo' &&
    hasRequestId(value)
  )
}

export function isNativeSelectWardrobePhotosRequest(
  value: unknown,
): value is NativeSelectWardrobePhotosRequest {
  return isRecord(value) && value.type === 'closet:native-select-wardrobe-photos' && hasRequestId(value)
}

/** 공유 사진은 앱에 내장된 웹 문서의 origin에서만 읽거나 정리할 수 있다. */
export function isTrustedSharedWardrobePhotoOrigin(url: unknown) {
  if (typeof url !== 'string') return false
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && parsed.origin === 'https://closet.native' && !parsed.username && !parsed.password
  } catch {
    return false
  }
}

/** 파일 경로 대신 공유 저장소가 발급한 UUID와 요청별 최대 개수만 허용한다. */
function hasSharedPhotoIds(ids: unknown, maximum: number): ids is string[] {
  return Array.isArray(ids) && ids.length > 0 && ids.length <= maximum
    && ids.every((id) => typeof id === 'string' && /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(id))
}

export function isNativeGetSharedWardrobePhotosRequest(value: unknown): value is NativeGetSharedWardrobePhotosRequest {
  return isRecord(value) && value.type === 'closet:native-get-shared-wardrobe-photos' && hasRequestId(value)
    && (value.ids === undefined || hasSharedPhotoIds(value.ids, 40))
}

export function isNativeGetSharedWardrobePhotoInboxRequest(value: unknown): value is NativeGetSharedWardrobePhotoInboxRequest {
  return isRecord(value) && value.type === 'closet:native-get-shared-wardrobe-photo-inbox' && hasRequestId(value)
}

export function isNativeGetSharedWardrobePhotoThumbnailsRequest(value: unknown): value is NativeGetSharedWardrobePhotoThumbnailsRequest {
  return isRecord(value) && value.type === 'closet:native-get-shared-wardrobe-photo-thumbnails' && hasRequestId(value)
    && hasSharedPhotoIds(value.ids, 12)
}

/** 파일 경로 대신 공유 저장소가 발급한 ID만 허용한다. */
export function isNativeAcknowledgeSharedWardrobePhotosRequest(value: unknown): value is NativeAcknowledgeSharedWardrobePhotosRequest {
  return isRecord(value) && value.type === 'closet:native-acknowledge-shared-wardrobe-photos' && hasRequestId(value)
    && hasSharedPhotoIds(value.ids, 100)
}

export function isNativeAuthSessionRequest(
  value: unknown,
): value is NativeAuthSessionRequest {
  return (
    isRecord(value) &&
    value.type === 'closet:native-auth-session' &&
    hasRequestId(value) &&
    (typeof value.accessToken === 'string' || value.accessToken === null)
  )
}

export function parseNativeBridgeRequest(
  rawMessage: string,
): NativeBridgeRequest | null {
  try {
    const value: unknown = JSON.parse(rawMessage)

    if (isNativeBridgeReadyMessage(value)) return value
    if (isNativeWebAppReadyMessage(value)) return value
    if (isNativeAppInfoRequest(value)) return value
    if (isNativeRewardedAdRequest(value)) return value
    if (isNativeAdPrivacyRequest(value)) return value
    if (isNativeOpenAppSettingsRequest(value)) return value
    if (isNativeRequestPermissionRequest(value)) return value
    if (isNativeCurrentLocationRequest(value)) return value
    if (isNativeCaptureWardrobePhotoRequest(value)) return value
    if (isNativeSelectWardrobePhotosRequest(value)) return value
    if (isNativeGetSharedWardrobePhotosRequest(value)) return value
    if (isNativeGetSharedWardrobePhotoInboxRequest(value)) return value
    if (isNativeGetSharedWardrobePhotoThumbnailsRequest(value)) return value
    if (isNativeAcknowledgeSharedWardrobePhotosRequest(value)) return value
    if (isNativeWardrobeCutoutRequest(value)) return value
    if (isNativeOpenExternalUrlRequest(value)) return value
    if (isNativeAuthSessionRequest(value)) return value
    if (isNativeGraphqlRequest(value)) return value
    if (isNativeCancelGraphqlRequest(value)) return value

    return null
  } catch {
    return null
  }
}

export function isNativeGraphqlRequest(value: unknown): value is NativeGraphqlRequest {
  return (
    isRecord(value) &&
    value.type === 'closet:native-graphql' &&
    hasRequestId(value) &&
    typeof value.query === 'string' &&
    value.query.trim().length > 0 &&
    (value.variables === undefined ||
      (isRecord(value.variables) && !Array.isArray(value.variables))) &&
    (value.finishPreviewInBackground === undefined ||
      (value.finishPreviewInBackground === true && /^\s*mutation\s+StartOutfitPreview\s*\(/.test(value.query)))
  )
}

export function isNativeCancelGraphqlRequest(
  value: unknown,
): value is NativeCancelGraphqlRequest {
  return (
    isRecord(value) &&
    value.type === 'closet:native-cancel-graphql' &&
    hasRequestId(value)
  )
}
