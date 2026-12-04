import { Image } from 'react-native'
import type { AccessibilityRole } from 'react-native'

const WORDMARK_IMAGE = require('../../../assets/wearroom-wordmark.png')
const WORDMARK_ASPECT_RATIO = 720 / 174

interface WearroomWordmarkProps {
  width?: number
  accessibilityRole?: AccessibilityRole
}

/** 밝은 화면에서 에스프레소 워드마크와 워시드 레드 포인트를 원본 비율로 표시한다. */
export function WearroomWordmark({
  width = 220,
  accessibilityRole = 'image',
}: WearroomWordmarkProps) {
  return (
    <Image
      accessible
      accessibilityLabel="wearroom"
      accessibilityRole={accessibilityRole}
      resizeMode="contain"
      source={WORDMARK_IMAGE}
      style={{ alignSelf: 'center', width, height: width / WORDMARK_ASPECT_RATIO }}
    />
  )
}
