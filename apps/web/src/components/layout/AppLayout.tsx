import { useEffect, useState } from 'react'
import { matchPath, Outlet, ScrollRestoration, useLocation } from 'react-router-dom'
import { GlobalUi } from '../GlobalUi'
import { getAccessToken } from '../../lib/auth'
import { markLegacySharedPhotosPending, resetLegacySharedPhotoSignal } from '../../features/closet/utils/sharedWardrobePhotoInbox'
import { resetSharedPhotoSession } from '../../features/closet/utils/sharedWardrobePhotoReceipt'
import { useUiStore } from '../../stores/useUiStore'
import { useWardrobeImageAnalysis } from '../../features/closet/hooks/useWardrobeImageAnalysis'
import { useClosetStore } from '../../features/closet/stores/useClosetStore'
import { OutfitRecommendationActions } from '../../features/plan/components/OutfitRecommendationActions'
import { TestAiCreditRefillButton } from '../../features/lookbook/components/TestAiCreditRefillButton'
import { AppHeader } from './AppHeader'
import { MobileTabBar } from './MobileTabBar'
import { useWearWeatherLocationSync } from '../../features/plan/hooks/useWearWeatherLocationSync'

/** 주요 탭의 공통 UI를 표시하고 허용된 날씨 지역을 동기화한다. 전체 화면으로 열리는 코디·옷 상세와 설정 하위 화면에서는 하단 탭을 숨겨 입력·저장 영역을 가리지 않는다. */
export function AppLayout() {
  const location = useLocation()
  // 날짜와 선택한 옷은 각 화면이 관리하고, 공통 하단 탭은 추천 버튼을 놓을 자리만 제공한다.
  const [recommendationSlot, setRecommendationSlot] = useState<HTMLDivElement | null>(null)
  useWearWeatherLocationSync(location.pathname)
  const hasHeaderRecommendations = ['/plan', '/closet', '/lookbook'].includes(location.pathname)
  // 플래너는 선택 날짜에 맞춰 추천을 열고 상단에는 기록만 남긴다.
  const isPlanner = location.pathname === '/plan'
  const isDetailRoute = [
    '/plan/:date',
    '/plan/:date/item/:itemId',
    '/closet/:itemId',
    '/closet/inbox',
    '/lookbook/new',
    '/wear-history',
    '/settings/style-profile',
    '/settings/statistics',
    '/settings/wear-reminder',
    '/settings/notifications-weather',
    '/settings/notifications',
    '/settings/weather-location',
    '/settings/app-info',
    '/settings/account',
  ]
    .some((pattern) => matchPath(pattern, location.pathname))
  const room = location.pathname.startsWith('/closet') || location.pathname.startsWith('/lookbook') ? 'wardrobe' : 'drawer'
  const disposeUploadedImages = useClosetStore(
    (state) => state.disposeUploadedImages,
  )
  const resetAnalysis = useWardrobeImageAnalysis((state) => state.resetAnalysis)
  const pushToast = useUiStore((state) => state.pushToast)

  // 네이티브는 상세·작성 중인 하위 경로를 유지한다. 공유 원본은 옷장을 열 때 확인할 수 있다.
  useEffect(() => {
    if (location.pathname === '/closet/inbox' || location.pathname.split('/').filter(Boolean).length <= 1) return
    const notify = () => {
      if (!window.ClosetNative?.getSharedWardrobePhotoInbox) markLegacySharedPhotosPending()
      pushToast('공유한 사진은 옷장에서 확인할 수 있어요.', 'info')
    }
    window.addEventListener('closet:native-shared-wardrobe-photos', notify)
    return () => window.removeEventListener('closet:native-shared-wardrobe-photos', notify)
  }, [location.pathname, pushToast])

  // 탭 간 로그인 변경과 보호된 화면 종료에서 이전 계정의 사진을 정리한다.
  useEffect(() => {
    let accessToken = getAccessToken()
    const handleStorage = () => {
      const nextAccessToken = getAccessToken()
      if (nextAccessToken === accessToken) return
      accessToken = nextAccessToken
      resetAnalysis()
      resetSharedPhotoSession()
      resetLegacySharedPhotoSignal()
    }
    window.addEventListener('storage', handleStorage)
    return () => {
      window.removeEventListener('storage', handleStorage)
      disposeUploadedImages()
      resetAnalysis()
      resetSharedPhotoSession()
      resetLegacySharedPhotoSignal()
    }
  }, [disposeUploadedImages, resetAnalysis])

  return (
    <div className="app-layout flow-root min-h-dvh bg-canvas text-ink">
      <GlobalUi />
      <div className="wearroom-shell" data-room={room} data-section={location.pathname.split('/')[1]}>
        <AppHeader actions={hasHeaderRecommendations ? (
          <>
            {location.pathname === '/plan' && <TestAiCreditRefillButton />}
            <OutfitRecommendationActions placement="header" showRecommendation={!isPlanner} />
          </>
        ) : undefined} />
        <main className="app-main mx-auto w-full max-w-6xl px-4 pt-2 pb-6 sm:px-8 sm:pt-4 sm:pb-12">
          <div className="room-page-enter" key={location.pathname.split('/')[1]}><Outlet context={recommendationSlot} /></div>
        </main>
      </div>
      {!isDetailRoute && <MobileTabBar recommendationRef={setRecommendationSlot} />}
      <ScrollRestoration />
    </div>
  )
}
