import { lazy } from 'react'

/** 첫 진입에서 번들 평가가 화면 갱신을 가로막지 않도록 fallback이 그려진 뒤 모듈을 읽는다. */
function afterTabPaint<T>(load: () => Promise<T>): Promise<T> {
  if (document.visibilityState === 'hidden') return load()
  return new Promise<void>((resolve) => {
    let frame = 0
    const finish = () => {
      window.cancelAnimationFrame(frame)
      window.clearTimeout(timeout)
      resolve()
    }
    const timeout = window.setTimeout(finish, 100)
    frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(finish)
    })
  }).then(load)
}

/** 플래너 탭 진입 시 하루·주간·월간 화면 코드를 불러온다. */
export const PlanPage = lazy(() =>
  afterTabPaint(() => import('../features/plan/pages/PlanPage').then(({ PlanPage }) => ({ default: PlanPage }))),
)

/** 옷장 탭 진입 시 옷 목록과 필터 화면 코드를 불러온다. */
export const ClosetPage = lazy(() =>
  afterTabPaint(() => import('../features/closet/pages/ClosetPage').then(({ ClosetPage }) => ({ default: ClosetPage }))),
)

/** 코디북 탭 진입 시 저장한 코디 목록 화면 코드를 불러온다. */
export const LookbookPage = lazy(() =>
  afterTabPaint(() => import('../features/lookbook/pages/LookbookPage').then(({ LookbookPage }) => ({ default: LookbookPage }))),
)

/** 설정 탭 진입 시 메뉴와 계정 화면 코드를 불러온다. */
export const SettingsPage = lazy(() =>
  afterTabPaint(() => import('../features/settings/pages/SettingsPage').then(({ SettingsPage }) => ({ default: SettingsPage }))),
)

/** 스타일 프로필 상세도 설정 모듈과 함께 필요한 경로에서만 불러온다. */
export const StyleProfilePage = lazy(() =>
  import('../features/settings/pages/SettingsPage').then(({ StyleProfilePage }) => ({ default: StyleProfilePage })),
)
