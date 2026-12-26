import { postNativeBridgeResponse } from './responses'
import type { NativeAuthSessionRequest, WebViewRef } from './types'

export async function handleNativeAuthSessionRequest(
  request: NativeAuthSessionRequest,
  webViewRef: WebViewRef,
  onAuthSessionChange?: (accessToken: string | null) => Promise<void> | void,
) {
  const { accessToken } = request
  try {
    if (accessToken !== null && (!accessToken.trim() || accessToken.startsWith('native-session:'))) {
      throw new Error('로그인 정보를 확인해주세요.')
    }
    await onAuthSessionChange?.(accessToken)
    postNativeBridgeResponse(webViewRef, request.id, {
      ok: true,
      data: null,
    })
  } catch (error) {
    postNativeBridgeResponse(webViewRef, request.id, {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : '로그인 상태를 저장하지 못했어요.',
    })
  }
}
