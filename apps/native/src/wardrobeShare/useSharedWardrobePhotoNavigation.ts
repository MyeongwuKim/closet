import { useEffect } from 'react'
import { AppState } from 'react-native'
import { listSharedWardrobePhotos, supportsSharedWardrobePhotos } from '../webview/bridge/sharedWardrobePhotoBridge'

/**
 * 로그인한 WebView가 준비되고 앱이 활성 상태일 때 공유 저장소를 확인한다.
 * 현재 문서에 새로 도착한 ID가 있을 때만 옷장 이동과 재조회 신호를 보낸다.
 * 공유 확장 파일 기록이 앱 복귀보다 늦더라도 전경에서 다시 확인한다.
 */
export function useSharedWardrobePhotoNavigation(ready: boolean, loadKey: string, onNewPhotos: () => void) {
  useEffect(() => {
    if (!ready || !supportsSharedWardrobePhotos) return
    let disposed = false
    let checking = false
    let knownIds = new Set<string>()
    const check = async () => {
      if (disposed || checking || AppState.currentState !== 'active') return
      checking = true
      try {
        const photos = await listSharedWardrobePhotos()
        if (disposed || AppState.currentState !== 'active') return
        const nextIds = new Set(photos.map(({ id }) => id))
        const hasNew = [...nextIds].some((id) => !knownIds.has(id))
        knownIds = nextIds
        if (hasNew) onNewPhotos()
      } catch {
        // 저장소의 일시 오류는 다음 활성 상태 확인에서 다시 조회한다.
      } finally {
        checking = false
      }
    }
    let timers: ReturnType<typeof setTimeout>[] = []
    const clearChecks = () => {
      timers.forEach(clearTimeout)
      timers = []
    }
    const checkOnActive = () => {
      clearChecks()
      void check()
      // 수신기 기록 완료와 앱 복귀가 겹치는 경우에만 짧게 다시 조회한다.
      timers = [setTimeout(() => { void check() }, 750), setTimeout(() => { void check() }, 2500)]
    }
    if (AppState.currentState === 'active') checkOnActive()
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') checkOnActive()
      else clearChecks()
    })
    return () => {
      disposed = true
      subscription.remove()
      clearChecks()
    }
  }, [ready, loadKey, onNewPhotos])
}
