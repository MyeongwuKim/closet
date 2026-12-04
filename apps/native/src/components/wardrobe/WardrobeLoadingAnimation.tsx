import { Animated } from 'react-native'
import { useWardrobeLoadingMotion } from './useWardrobeLoadingMotion'

const HANGER_IMAGE = require('../../../assets/studio-rail-hanger.png')

interface WardrobeLoadingAnimationProps {
  size?: number
  isAnimating?: boolean
}

/** 밝은 오류 화면에서 브랜드 옷걸이를 표시한다. 로딩용으로 쓰일 때는 중심에서 작게 흔든다. */
export function WardrobeLoadingAnimation({
  size = 112,
  isAnimating = true,
}: WardrobeLoadingAnimationProps) {
  const { sway } = useWardrobeLoadingMotion(isAnimating)
  return (
    <Animated.Image
      accessible
      accessibilityRole="image"
      accessibilityLabel="wearroom 옷걸이"
      source={HANGER_IMAGE}
      resizeMode="contain"
      style={{
        width: size,
        height: size,
        transform: [{ rotate: sway.interpolate({ inputRange: [-1, 1], outputRange: ['-2.5deg', '2.5deg'] }) }],
      }}
    />
  )
}
