export type WebViewRef = {
  current: {
    injectJavaScript: (script: string) => void
  } | null
}

export interface NativeBridgeReadyMessage {
  type: 'closet:native-bridge-ready'
}

export interface NativeWebAppReadyMessage {
  type: 'closet:web-app-ready'
}

export interface NativeAppInfoRequest {
  type: 'closet:native-app-info'
  id: string
}

export interface NativeRewardedAdRequest {
  type: 'closet:native-rewarded-ad'
  id: string
  sessionId: string
}

export interface NativeAdPrivacyRequest {
  type: 'closet:native-ad-privacy'
  id: string
}

export interface NativeOpenAppSettingsRequest {
  type: 'closet:native-open-app-settings'
  id: string
}

export interface NativeRequestPermissionRequest {
  type: 'closet:native-request-permission'
  id: string
  permission: 'notifications' | 'location'
}

export interface NativeCurrentLocationRequest {
  type: 'closet:native-current-location'
  id: string
}

export interface NativeCaptureWardrobePhotoRequest {
  type: 'closet:native-capture-wardrobe-photo'
  id: string
}

export interface NativeSelectWardrobePhotosRequest {
  type: 'closet:native-select-wardrobe-photos'
  id: string
}

export interface NativeGetSharedWardrobePhotosRequest {
  type: 'closet:native-get-shared-wardrobe-photos'
  id: string
  /** 선택한 공유 ID만 원본으로 읽는다. 이전 웹 번들은 생략하고 전체를 읽는다. */
  ids?: string[]
}

export interface NativeGetSharedWardrobePhotoInboxRequest {
  type: 'closet:native-get-shared-wardrobe-photo-inbox'
  id: string
}

export interface NativeGetSharedWardrobePhotoThumbnailsRequest {
  type: 'closet:native-get-shared-wardrobe-photo-thumbnails'
  id: string
  ids: string[]
}

export interface NativeAcknowledgeSharedWardrobePhotosRequest {
  type: 'closet:native-acknowledge-shared-wardrobe-photos'
  id: string
  ids: string[]
}

export interface NativeWardrobeCutoutRequest {
  type: 'closet:native-wardrobe-cutout'
  id: string
  imageBase64: string
}

export interface NativeWardrobePhotoAsset {
  base64: string
  mimeType: 'image/jpeg'
  fileName: string
  width: number
  height: number
  fileSize?: number
}

export type NativeCaptureWardrobePhotoResult =
  | { status: 'captured'; asset: NativeWardrobePhotoAsset }
  | { status: 'cancelled' }
  | { status: 'permission-denied'; canAskAgain: boolean }
  | { status: 'error'; code?: string; message: string }

export interface NativeOpenExternalUrlRequest {
  type: 'closet:native-open-external-url'
  id: string
  url: string
}

export interface NativeAuthSessionRequest {
  type: 'closet:native-auth-session'
  id: string
  accessToken: string | null
}

export interface NativeGraphqlRequest {
  type: 'closet:native-graphql'
  id: string
  query: string
  variables?: Record<string, unknown>
  /** iOS에서 룩북 접수 응답을 받을 때까지 실행 시간을 연장한다. */
  finishPreviewInBackground?: true
}

export interface NativeCancelGraphqlRequest {
  type: 'closet:native-cancel-graphql'
  id: string
}

export type NativeBridgeRequest =
  | NativeRewardedAdRequest
  | NativeAdPrivacyRequest
  | NativeBridgeReadyMessage
  | NativeWebAppReadyMessage
  | NativeAppInfoRequest
  | NativeOpenAppSettingsRequest
  | NativeRequestPermissionRequest
  | NativeCurrentLocationRequest
  | NativeCaptureWardrobePhotoRequest
  | NativeSelectWardrobePhotosRequest
  | NativeGetSharedWardrobePhotosRequest
  | NativeGetSharedWardrobePhotoInboxRequest
  | NativeGetSharedWardrobePhotoThumbnailsRequest
  | NativeAcknowledgeSharedWardrobePhotosRequest
  | NativeWardrobeCutoutRequest
  | NativeOpenExternalUrlRequest
  | NativeAuthSessionRequest
  | NativeGraphqlRequest
  | NativeCancelGraphqlRequest

export type NativeBridgeResponse<T> =
  | { ok: true; data: T; partial?: true }
  | { ok: false; error: string }
