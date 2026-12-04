/** Expo 런치 설정과 같은 정적 로고 캔버스 크기(pt). */
export const WARDROBE_HERO_SIZE = 280

/** 두 시작 화면에서 안전 영역 하단과 로딩 안내 사이에 유지하는 간격(pt). */
export const WARDROBE_LOADING_STATUS_BOTTOM = 64

/** 로그인 화면에서 측정한 안전 영역 하단을 전체 창 기준 여백으로 변환한다. */
export function getWardrobeSplashBottomInset(windowHeight: number, viewportTop: number, viewportHeight: number) {
  return Math.max(0, windowHeight - viewportTop - viewportHeight)
}
