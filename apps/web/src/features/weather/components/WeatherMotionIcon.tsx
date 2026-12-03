import { useEffect, useRef } from 'react'
import type { IconHandle } from '@animateicons/react'
import { SunIcon } from '@animateicons/react/lucide/sun-icon'
import { CloudSunIcon } from '@animateicons/react/lucide/cloud-sun-icon'
import { CloudIcon } from '@animateicons/react/lucide/cloud-icon'
import { CloudFogIcon } from '@animateicons/react/lucide/cloud-fog-icon'
import { CloudDrizzleIcon } from '@animateicons/react/lucide/cloud-drizzle-icon'
import { CloudRainIcon } from '@animateicons/react/lucide/cloud-rain-icon'
import { CloudSnowIcon } from '@animateicons/react/lucide/cloud-snow-icon'
import { CloudLightningIcon } from '@animateicons/react/lucide/cloud-lightning-icon'

interface WeatherMotionIconProps {
  weatherCode?: number
  size?: number
  className?: string
  animateOnChange?: boolean
}

/** Open-Meteo 날씨 코드의 분류에 맞는 아이콘을 고른다. 값이 없거나 알 수 없는 코드는 일반 날씨 아이콘을 사용한다. */
function getWeatherIconKind(code?: number) {
  if (code === 0) return 'sun'
  if (code === 3) return 'cloud'
  if (code === 45 || code === 48) return 'fog'
  if (code !== undefined && code >= 51 && code <= 57) return 'drizzle'
  if (code !== undefined && ((code >= 61 && code <= 67) || (code >= 80 && code <= 82))) return 'rain'
  if (code !== undefined && ((code >= 71 && code <= 77) || code === 85 || code === 86)) return 'snow'
  if (code !== undefined && code >= 95 && code <= 99) return 'lightning'
  return 'cloud-sun'
}

/** AnimateIcons의 Lucide 날씨 아이콘을 표시한다. 플래너 제목은 실제 날씨 코드가 도착하거나 달라질 때 한 번만 재생하며 모션 감소 설정은 라이브러리가 처리한다. */
export function WeatherMotionIcon({ weatherCode, size = 16, className, animateOnChange = false }: WeatherMotionIconProps) {
  const kind = getWeatherIconKind(weatherCode)
  const iconRef = useRef<IconHandle>(null)

  useEffect(() => {
    if (animateOnChange) iconRef.current?.startAnimation()
  }, [weatherCode, animateOnChange])

  const ref = animateOnChange ? iconRef : undefined
  const props = { size, duration: 0.8, className, 'aria-hidden': true, 'data-weather-code': weatherCode ?? 'unknown', 'data-weather-icon': kind }
  switch (kind) {
    case 'sun': return <SunIcon ref={ref} {...props} />
    case 'cloud': return <CloudIcon ref={ref} {...props} />
    case 'fog': return <CloudFogIcon ref={ref} {...props} />
    case 'drizzle': return <CloudDrizzleIcon ref={ref} {...props} />
    case 'rain': return <CloudRainIcon ref={ref} {...props} />
    case 'snow': return <CloudSnowIcon ref={ref} {...props} />
    case 'lightning': return <CloudLightningIcon ref={ref} {...props} />
    default: return <CloudSunIcon ref={ref} {...props} />
  }
}
