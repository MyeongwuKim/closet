/** 두 시작 화면에서 안전 영역 하단과 워드마크 안내 사이에 유지하는 간격(pt). */
export const WARDROBE_LOADING_STATUS_BOTTOM = 64

/** 전체 창 중앙에 놓인 iOS 런치 이미지와 안전 영역 안의 옷장 중심을 맞춘다. */
export function getWardrobeSplashOffset(windowHeight: number, viewportTop: number, localCenter: number) {
  return windowHeight / 2 - viewportTop - localCenter
}

/** 로그인 화면에서 측정한 안전 영역 하단을 전체 창 기준 여백으로 변환한다. */
export function getWardrobeSplashBottomInset(windowHeight: number, viewportTop: number, viewportHeight: number) {
  return Math.max(0, windowHeight - viewportTop - viewportHeight)
}
