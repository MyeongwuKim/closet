import { useEffect, useRef, useState } from 'react'
import { Animated, Image, StyleSheet, View } from 'react-native'

import { WARDROBE_HERO_SIZE } from './wardrobeSplashLayout'
const SPLASH_LOCKUP_IMAGE = require('../../../assets/studio-rail-splash.png')
// 로고 원본에서 옷걸이와 워드마크 사이의 투명 영역을 분할한다.
const HANGER_REGION_HEIGHT = 150

interface WardrobeProgressHeroProps {
  /** 0은 정적 스플래시와 일치하고 1은 옷걸이의 작은 흔들림이 끝난 상태다. */
  progress: Animated.Value
  size?: number
  /** 원본의 두 영역이 모두 로드되면 런치 화면을 닫도록 알린다. */
  onImageLoad?: () => void
}

/**
 * 런치와 같은 PNG의 옷걸이 영역만 작게 회전하고 워드마크는 고정한다.
 * 처음에는 두 영역이 원본 좌표에 그대로 표시되어 정적 스플래시와 일치한다.
 */
export function WardrobeProgressHero({
  progress,
  size = WARDROBE_HERO_SIZE,
  onImageLoad,
}: WardrobeProgressHeroProps) {
  const [loadedMask, setLoadedMask] = useState(0)
  const hasReportedLoad = useRef(false)
  const hangerHeight = size * HANGER_REGION_HEIGHT / WARDROBE_HERO_SIZE
  const rotate = progress.interpolate({
    inputRange: [0, 0.36, 0.7, 1],
    outputRange: ['0deg', '-4deg', '2deg', '0deg'],
    extrapolate: 'clamp',
  })

  useEffect(() => {
    if (loadedMask !== 3 || hasReportedLoad.current) return
    hasReportedLoad.current = true
    onImageLoad?.()
  }, [loadedMask, onImageLoad])

  return (
    <View accessible accessibilityRole="image" accessibilityLabel="wearroom" style={{ width: size, height: size }}>
      <Animated.View style={[styles.region, { width: size, height: hangerHeight, transform: [{ rotate }] }]}>
        <Image
          accessible={false}
          source={SPLASH_LOCKUP_IMAGE}
          onLoad={() => setLoadedMask((mask) => mask | 1)}
          resizeMode="contain"
          style={{ width: size, height: size }}
        />
      </Animated.View>
      <View style={[styles.region, { top: hangerHeight, width: size, height: size - hangerHeight }]}>
        <Image
          accessible={false}
          source={SPLASH_LOCKUP_IMAGE}
          onLoad={() => setLoadedMask((mask) => mask | 2)}
          resizeMode="contain"
          style={{ top: -hangerHeight, width: size, height: size }}
        />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  region: {
    position: 'absolute',
    overflow: 'hidden',
  },
})
