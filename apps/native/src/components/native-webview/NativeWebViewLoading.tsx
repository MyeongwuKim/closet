import type { WebBundleProgressStage } from '../../webBundle/webBundleTypes'
import { getWebBundleLoadingPresentation, getWebBundleLoadingReveal } from '../../webBundle/webBundleLoadingPresentation'
import { wearroomColors } from '../../theme/wearroomTheme'
import { useEffect, useState } from 'react'
import { AccessibilityInfo, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import { WearroomWordmark } from '../branding/WearroomWordmark'
import { WardrobeLoadingAnimation } from '../wardrobe/WardrobeLoadingAnimation'
import { WardrobeProgressHero } from '../wardrobe/WardrobeProgressHero'

const SLOW_LOADING_MESSAGE_DELAY_MS = 5_000

interface NativeWebViewLoadingProps {
  visible: boolean
  canOpenWardrobe: boolean
  /** 로그인 확인에서 이미 측정한 하단 안전 영역. 준비 화면을 거치지 않았으면 null이다. */
  startupBottomInset: number | null
  onInitialFrameReady: () => void
  stage?: WebBundleProgressStage
  bundleProgress?: number
  /** 실제 번들 내려받기·검증·적용을 거친 경우에만 진행 면을 표시한다. */
  isUpdatingBundle?: boolean
  error?: string | null
  onRetry?: () => void
}

/**
 * 실제 WebView 준비 단계에 맞춰 코랄 로고 위에 브라운 영역을 펼치고, 첫 본문이 준비되면 양쪽으로 연다.
 * 오류에서는 기존의 밝은 복구 화면과 재시도 버튼을 표시한다.
 */
export function NativeWebViewLoading({
  visible,
  canOpenWardrobe,
  startupBottomInset,
  onInitialFrameReady,
  stage = 'preparing',
  bundleProgress = 0,
  isUpdatingBundle = false,
  error,
  onRetry,
}: NativeWebViewLoadingProps) {
  const [isViewportReady, setIsViewportReady] = useState(false)
  const [isLogoLoaded, setIsLogoLoaded] = useState(false)
  const [isPresented, setIsPresented] = useState(true)
  const [isTakingLonger, setIsTakingLonger] = useState(false)
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null)

  useEffect(() => {
    let active = true
    let changed = false
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      changed = true
      setReduceMotion(enabled)
    })
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active && !changed) setReduceMotion(enabled)
    }).catch(() => { if (active && !changed) setReduceMotion(true) })
    return () => { active = false; subscription.remove() }
  }, [])

  // 전체 창 중앙에 로고가 그려질 때까지 런치 화면을 유지한다.
  useEffect(() => {
    if (canOpenWardrobe || !isViewportReady || (!isLogoLoaded && !error)) return
    const frame = requestAnimationFrame(onInitialFrameReady)
    return () => cancelAnimationFrame(frame)
  }, [canOpenWardrobe, error, isLogoLoaded, isViewportReady, onInitialFrameReady])

  useEffect(() => {
    if (visible) setIsPresented(true)
    else if (reduceMotion || error) setIsPresented(false)
  }, [error, reduceMotion, visible])

  useEffect(() => {
    if (!visible || error) {
      setIsTakingLonger(false)
      return
    }
    const timer = setTimeout(() => setIsTakingLonger(true), SLOW_LOADING_MESSAGE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [error, visible])

  if (!visible && !isPresented) return <StatusBar style="dark" />
  const presentation = getWebBundleLoadingPresentation(stage)
  const message = isTakingLonger && stage !== 'rollback' ? '옷장을 정리하고 있어요. 잠시만요!' : presentation.message
  const reveal = canOpenWardrobe ? getWebBundleLoadingReveal(stage, bundleProgress, isUpdatingBundle) : 0
  return (
    <View accessibilityViewIsModal={visible} onLayout={() => setIsViewportReady(true)} style={styles.container}>
      <StatusBar style={!error && reveal >= 0.75 ? 'light' : 'dark'} />
      {!error ? (
        <WardrobeProgressHero
          reveal={reveal}
          open={!visible}
          reduceMotion={reduceMotion}
          caption={canOpenWardrobe && visible ? message : undefined}
          bottomInset={startupBottomInset}
          onImageLoad={() => setIsLogoLoaded(true)}
          onOpened={() => setIsPresented(false)}
        />
      ) : (
        <SafeAreaView style={styles.errorContainer}>
          <View style={styles.viewport}>
            <WardrobeLoadingAnimation isAnimating={false} />
            <View style={styles.errorStatus}>
              <WearroomWordmark width={185} />
              <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.title}>화면을 불러오지 못했어요</Text>
              <Text style={styles.description}>{error}</Text>
              {onRetry ? (
                <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retry}>
                  <Text style={styles.retryText}>다시 시도</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </SafeAreaView>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  errorContainer: { flex: 1, backgroundColor: wearroomColors.canvas },
  viewport: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  errorStatus: { marginTop: 24, paddingHorizontal: 24, alignItems: 'center' },
  title: {
    marginTop: 8,
    color: wearroomColors.muted,
    fontSize: 13,
    letterSpacing: -0.2,
    textAlign: 'center',
  },
  description: {
    marginTop: 12,
    color: wearroomColors.muted,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  retry: {
    marginTop: 20,
    overflow: 'hidden',
    borderRadius: 14,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 10,
    backgroundColor: wearroomColors.accent,
  },
  retryText: {
    color: wearroomColors.surface,
    fontSize: 14,
    fontWeight: '600',
  },
})
