import { useEffect, useRef, useState } from 'react'
import { Animated, Easing, Image, SafeAreaView, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { wearroomColors } from '../../theme/wearroomTheme'
import { WARDROBE_HERO_SIZE, WARDROBE_LOADING_STATUS_BOTTOM } from './wardrobeSplashLayout'

const SPLASH_LOCKUP_IMAGE = require('../../../assets/studio-rail-splash.png')
const INVERSE_LOCKUP_IMAGE = require('../../../assets/studio-rail-splash-inverse.png')

interface WardrobeProgressHeroProps {
  /** 중앙에서 펼쳐질 브라운 영역의 비율. 실제 준비 단계에 따라 0~1 사이로 전달한다. */
  reveal: number
  /** 실제 다음 화면이 준비된 뒤에만 양쪽 패널을 열어 제거한다. */
  open: boolean
  reduceMotion: boolean | null
  caption?: string
  bottomInset?: number | null
  onImageLoad?: () => void
  onOpened: () => void
}

/**
 * 정적 스플래시와 같은 코랄 로고에서 중앙의 브라운 면을 펼친다.
 * 고정된 로고를 서로 다른 색의 패널로 잘라 표시하고, 준비 완료 시 패널을 양쪽으로 밀어 실제 화면을 드러낸다.
 */
export function WardrobeProgressHero({
  reveal, open, reduceMotion, caption, bottomInset, onImageLoad, onOpened,
}: WardrobeProgressHeroProps) {
  const window = useWindowDimensions()
  const [layout, setLayout] = useState<{ width: number; height: number } | null>(null)
  const { width, height } = layout ?? window
  const half = width / 2
  const logoSize = Math.min(WARDROBE_HERO_SIZE, width)
  const expansion = useRef(new Animated.Value(0)).current
  const door = useRef(new Animated.Value(0)).current
  const activity = useRef(new Animated.Value(1)).current
  const [loadedMask, setLoadedMask] = useState(0)
  const hasReportedLoad = useRef(false)
  const openedCallback = useRef(onOpened)
  openedCallback.current = onOpened

  useEffect(() => {
    if (!layout || loadedMask !== 15 || hasReportedLoad.current) return
    hasReportedLoad.current = true
    onImageLoad?.()
  }, [layout, loadedMask, onImageLoad])

  useEffect(() => {
    if (reduceMotion === null && !open) return
    // 접근성 설정 응답이 늦어도 준비된 앱 화면의 표시를 지연하지 않는다.
    if (reduceMotion !== false) {
      expansion.setValue(open ? 1 : reveal)
      door.setValue(open ? 1 : 0)
      if (open) openedCallback.current()
      return
    }
    if (!open) door.setValue(0)
    // 애니메이션 중 새 로딩이나 오류가 발생하면 기존 전환을 취소하고 현재 상태를 다시 표시한다.
    const expand = Animated.timing(expansion, {
      toValue: open ? 1 : reveal,
      duration: open ? (reveal === 0 ? 170 : 110) : 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    })
    const animation = open ? Animated.sequence([
      expand,
      Animated.timing(door, { toValue: 1, duration: 280, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
    ]) : expand
    animation.start(({ finished }) => { if (finished && open) openedCallback.current() })
    return () => animation.stop()
  }, [door, expansion, open, reduceMotion, reveal])

  useEffect(() => {
    if (open || !caption || reduceMotion !== false) { activity.setValue(1); return }
    // 진행률이 없는 준비 구간에서도 요청이 계속 진행 중임을 작은 점 하나로 표현한다.
    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(activity, { toValue: 0.35, duration: 720, easing: Easing.inOut(Easing.quad), useNativeDriver: true, isInteraction: false }),
      Animated.timing(activity, { toValue: 1, duration: 720, easing: Easing.inOut(Easing.quad), useNativeDriver: true, isInteraction: false }),
    ]))
    pulse.start()
    return () => pulse.stop()
  }, [activity, caption, open, reduceMotion])

  const face = (inverse: boolean, left: number, loadBit: number, offset?: Animated.AnimatedInterpolation<number>) => {
    const StatusArea = bottomInset != null ? View : SafeAreaView
    return (
      <Animated.View style={[styles.face, { width, height, left, backgroundColor: inverse ? wearroomColors.ink : wearroomColors.secondaryFill }, offset && { transform: [{ translateX: offset }] }]}>
        <Image accessible={false} source={inverse ? INVERSE_LOCKUP_IMAGE : SPLASH_LOCKUP_IMAGE}
          resizeMode="contain" onLoad={() => setLoadedMask((mask) => mask | loadBit)} style={{ width: logoSize, height: logoSize }} />
        {caption ? (
          <StatusArea style={styles.statusArea}>
            <View style={styles.statusViewport}>
              <View style={[styles.status, bottomInset != null && { bottom: WARDROBE_LOADING_STATUS_BOTTOM + bottomInset }]}>
                <View style={styles.captionRow}>
                  <Animated.View style={[styles.activityDot, { opacity: activity, backgroundColor: inverse ? wearroomColors.secondaryFill : wearroomColors.secondary }]} />
                  <Text style={[styles.caption, { color: inverse ? wearroomColors.surface : wearroomColors.ink }]}>{caption}</Text>
                </View>
              </View>
            </View>
          </StatusArea>
        ) : null}
      </Animated.View>
    )
  }

  return (
    <View style={styles.container} onLayout={({ nativeEvent: { layout: { width, height } } }) => setLayout((current) => current?.width === width && current.height === height ? current : { width, height })} accessible accessibilityRole={caption ? 'progressbar' : 'image'}
      accessibilityLabel="wearroom" accessibilityValue={caption ? { text: caption } : undefined} accessibilityLiveRegion="polite">
      {([0, 1] as const).map((side) => {
        const direction = side === 0 ? -1 : 1
        const left = side * half
        const faceLeft = -left
        // 반대 방향의 내부 이동으로 브라운 영역의 로고는 코랄 영역과 같은 창 좌표에 고정한다.
        const maskOffset = expansion.interpolate({ inputRange: [0, 1], outputRange: [-direction * half, 0] })
        const inverseOffset = expansion.interpolate({ inputRange: [0, 1], outputRange: [direction * half, 0] })
        const doorOffset = door.interpolate({ inputRange: [0, 1], outputRange: [0, direction * half] })
        return (
          <Animated.View key={side} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
            style={[styles.panel, { width: half, left, transform: [{ translateX: doorOffset }] }]}>
            {face(false, faceLeft, 1 << side)}
            <Animated.View style={[styles.mask, { width: half, transform: [{ translateX: maskOffset }] }]}>
              {face(true, faceLeft, 1 << (side + 2), inverseOffset)}
            </Animated.View>
          </Animated.View>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  panel: { position: 'absolute', top: 0, bottom: 0, overflow: 'hidden' },
  mask: { position: 'absolute', top: 0, bottom: 0, overflow: 'hidden' },
  face: { position: 'absolute', top: 0, alignItems: 'center', justifyContent: 'center' },
  statusArea: { ...StyleSheet.absoluteFillObject },
  statusViewport: { flex: 1 },
  status: { position: 'absolute', bottom: WARDROBE_LOADING_STATUS_BOTTOM, right: 24, left: 24, alignItems: 'center' },
  captionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, maxWidth: '100%' },
  activityDot: { width: 6, height: 6, borderRadius: 3, flexShrink: 0 },
  caption: { flexShrink: 1, fontSize: 13, fontWeight: '500', letterSpacing: -0.2, textAlign: 'center' },
})
