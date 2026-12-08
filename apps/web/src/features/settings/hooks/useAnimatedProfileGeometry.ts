import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { interpolateProfileSilhouetteGeometry, sameProfileSilhouetteGeometry, type ProfileSilhouetteGeometry } from '../utils/profileSilhouetteGeometry'

const DURATION_MS = 260
const MOTION_QUERY = '(prefers-reduced-motion: reduce)'

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(MOTION_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

function reducedMotionSnapshot() {
  return window.matchMedia(MOTION_QUERY).matches
}

/** 새 목표가 들어오면 직전 프레임에서 다시 시작한다. 사용자가 입력한 값과 저장 검증은 애니메이션과 분리한다. */
export function useAnimatedProfileGeometry(target: ProfileSilhouetteGeometry) {
  const reduceMotion = useSyncExternalStore(subscribeReducedMotion, reducedMotionSnapshot, () => false)
  const [displayed, setDisplayed] = useState(target)
  const current = useRef(target)

  useLayoutEffect(() => {
    const from = current.current
    const duration = reduceMotion || sameProfileSilhouetteGeometry(from, target) ? 0 : DURATION_MS
    const start = performance.now()
    let frame: number
    const tick = (now: number) => {
      const linear = duration === 0 ? 1 : Math.min(1, Math.max(0, (now - start) / duration))
      const next = interpolateProfileSilhouetteGeometry(from, target, 1 - (1 - linear) ** 3)
      current.current = next
      setDisplayed(next)
      if (linear < 1) frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [target, reduceMotion])

  const geometry = reduceMotion ? target : displayed
  return { geometry, animating: !sameProfileSilhouetteGeometry(geometry, target) }
}
