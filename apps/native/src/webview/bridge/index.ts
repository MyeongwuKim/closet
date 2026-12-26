import type { WebViewMessageEvent } from 'react-native-webview'
import { handleNativeAppInfoRequest } from './appInfoBridge'
import { handleNativeAdPrivacy, handleNativeRewardedAd } from './rewardedAdBridge'
import { handleNativeOpenAppSettingsRequest } from './appSettingsBridge'
import { handleNativeAuthSessionRequest } from './authSessionBridge'
import { handleNativeCaptureWardrobePhoto } from './cameraBridge'
import { handleNativeSelectWardrobePhotos } from './wardrobeAlbumBridge'
import { handleNativeGetSharedWardrobePhotos, handleNativeGetSharedWardrobePhotoInbox, handleNativeGetSharedWardrobePhotoThumbnails, handleNativeAcknowledgeSharedWardrobePhotos } from './sharedWardrobePhotoBridge'
import { isTrustedWebViewOrigin } from './webViewPolicy'
import { postNativeBridgeResponse } from './responses'
import { handleNativeWardrobeCutout } from './wardrobeCutoutBridge'
import { cancelNativeGraphqlRequest, handleNativeGraphqlRequest } from './graphqlBridge'
import { handleNativeOpenExternalUrlRequest } from './externalLinkBridge'
import { handleNativeCurrentLocationRequest } from './locationBridge'
import { handleNativeRequestPermission } from './permissionBridge'
import { beginPreviewSubmissionBackgroundTask } from './previewSubmissionBackgroundTask'
import {
  isNativeAppInfoRequest,
  isNativeRewardedAdRequest,
  isNativeAdPrivacyRequest,
  isNativeAuthSessionRequest,
  isNativeBridgeReadyMessage,
  isNativeCancelGraphqlRequest,
  isNativeCaptureWardrobePhotoRequest,
  isNativeSelectWardrobePhotosRequest,
  isNativeGetSharedWardrobePhotosRequest,
  isNativeGetSharedWardrobePhotoInboxRequest,
  isNativeGetSharedWardrobePhotoThumbnailsRequest,
  isNativeAcknowledgeSharedWardrobePhotosRequest,
  isNativeCurrentLocationRequest,
  isNativeGraphqlRequest,
  isNativeOpenAppSettingsRequest,
  isNativeOpenExternalUrlRequest,
  isNativeRequestPermissionRequest,
  isNativeWebAppReadyMessage,
  isNativeWardrobeCutoutRequest,
  parseNativeBridgeRequest,
} from './messageGuards'
import type { WebViewRef } from './types'

export { createClosetWebViewBridgeScript } from './injectedScript'

interface NativeBridgeHandlers {
  accessToken?: string
  onReady?: () => void
  onWebAppReady?: () => void
  onAuthSessionChange?: (
    accessToken: string | null,
  ) => Promise<void> | void
}

export async function handleNativeBridgeMessage(
  event: WebViewMessageEvent,
  webViewRef: WebViewRef,
  handlers: NativeBridgeHandlers = {},
) {
  if (!isTrustedWebViewOrigin(event.nativeEvent.url)) return
  const request = parseNativeBridgeRequest(event.nativeEvent.data)
  if (!request) return

  if (isNativeRewardedAdRequest(request)) {
    await handleNativeRewardedAd(request, webViewRef, handlers.accessToken)
    return
  }
  if (isNativeAdPrivacyRequest(request)) {
    await handleNativeAdPrivacy(request, webViewRef)
    return
  }

  if (isNativeBridgeReadyMessage(request)) {
    handlers.onReady?.()
    return
  }

  if (isNativeWebAppReadyMessage(request)) {
    handlers.onWebAppReady?.()
    return
  }

  if (isNativeGraphqlRequest(request)) {
    await handleNativeGraphqlRequest(request, webViewRef, handlers.accessToken, beginPreviewSubmissionBackgroundTask)
    return
  }

  if (isNativeCancelGraphqlRequest(request)) {
    cancelNativeGraphqlRequest(request.id)
    return
  }

  if (isNativeAppInfoRequest(request)) {
    await handleNativeAppInfoRequest(request, webViewRef)
    return
  }

  if (isNativeOpenAppSettingsRequest(request)) {
    await handleNativeOpenAppSettingsRequest(request, webViewRef)
    return
  }

  if (isNativeRequestPermissionRequest(request)) {
    await handleNativeRequestPermission(request, webViewRef, handlers.accessToken)
    return
  }

  if (isNativeCurrentLocationRequest(request)) {
    await handleNativeCurrentLocationRequest(request, webViewRef)
    return
  }

  if (isNativeCaptureWardrobePhotoRequest(request)) {
    await handleNativeCaptureWardrobePhoto(request, webViewRef)
    return
  }

  if (isNativeSelectWardrobePhotosRequest(request)) {
    await handleNativeSelectWardrobePhotos(request, webViewRef)
    return
  }

  if (isNativeGetSharedWardrobePhotosRequest(request) || isNativeGetSharedWardrobePhotoInboxRequest(request) || isNativeGetSharedWardrobePhotoThumbnailsRequest(request) || isNativeAcknowledgeSharedWardrobePhotosRequest(request)) {
    if (!handlers.accessToken) {
      postNativeBridgeResponse(webViewRef, request.id, { ok: false, error: '로그인 후 공유 사진을 확인해주세요.' })
      return
    }
    if (isNativeGetSharedWardrobePhotosRequest(request)) await handleNativeGetSharedWardrobePhotos(request, webViewRef)
    else if (isNativeGetSharedWardrobePhotoInboxRequest(request)) await handleNativeGetSharedWardrobePhotoInbox(request, webViewRef)
    else if (isNativeGetSharedWardrobePhotoThumbnailsRequest(request)) await handleNativeGetSharedWardrobePhotoThumbnails(request, webViewRef)
    else await handleNativeAcknowledgeSharedWardrobePhotos(request, webViewRef)
    return
  }

  if (isNativeWardrobeCutoutRequest(request)) {
    await handleNativeWardrobeCutout(request, webViewRef)
    return
  }

  if (isNativeAuthSessionRequest(request)) {
    await handleNativeAuthSessionRequest(
      request,
      webViewRef,
      handlers.onAuthSessionChange,
    )
    return
  }

  if (isNativeOpenExternalUrlRequest(request)) {
    await handleNativeOpenExternalUrlRequest(request, webViewRef)
  }
}
