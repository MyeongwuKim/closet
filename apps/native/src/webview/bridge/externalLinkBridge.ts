import { Linking } from 'react-native'
import { postNativeBridgeResponse } from './responses'
import type { NativeOpenExternalUrlRequest, WebViewRef } from './types'
import { getExternalUrl } from './webViewPolicy'

/** 외부 앱 열기에 실패해도 요청한 URL을 오류 응답에 포함하지 않는다. */
export async function openExternalUrl(urlValue: string) {
  const url = getExternalUrl(urlValue)
  if (!url) throw new Error('지원하지 않는 외부 링크예요.')
  try {
    await Linking.openURL(url)
  } catch {
    throw new Error('링크를 열지 못했어요.')
  }
}

export async function handleNativeOpenExternalUrlRequest(
  request: NativeOpenExternalUrlRequest,
  webViewRef: WebViewRef,
) {
  try {
    await openExternalUrl(request.url)
    postNativeBridgeResponse(webViewRef, request.id, {
      ok: true,
      data: null,
    })
  } catch (error) {
    postNativeBridgeResponse(webViewRef, request.id, {
      ok: false,
      error: error instanceof Error ? error.message : '링크를 열지 못했어요.',
    })
  }
}
