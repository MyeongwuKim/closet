import type { FashionMaterial, FashionWarmth, Season } from '@closet/types'
import { CircleEllipsis, CircleHelp, Hash, Layers2, Snowflake, Tag, Thermometer, ThermometerSun, Wheat } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import './RegistrationIcon.css'

type RegistrationIconName = Season | 'all' | FashionMaterial | FashionWarmth | 'brand' | 'storage' | 'tags'

interface RegistrationIconProps {
  name: RegistrationIconName
  size?: number
  /** 목록 필터에서는 입자가 퍼지는 범위와 재생 시간을 줄인다. */
  compact?: boolean
  /** 선택지 목록처럼 동작 피드백이 필요 없는 곳에서는 효과 레이어를 생략한다. */
  animated?: boolean
  /** 선택창이 열릴 때 현재 소재나 보온감에 효과를 한 번 표시한다. */
  playOnOpen?: boolean
}

function glyph(paths: ReactNode, color = 'currentColor') {
  return (
    <svg
      viewBox="0 0 28 28" width="100%" height="100%" fill="none"
      stroke={color} strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"
    >
      {paths}
    </svg>
  )
}

const icons: Record<RegistrationIconName, ReactNode> = {
  spring: glyph(
    <>
      <path d="M10 7c-1-7 10-7 8 0 7-2 10 8 3 9 5.4 5.2-3 11.5-7 5-3.6 6.5-12.3.4-7-5C0 14-1 5 10 7Z" fill="#f2b8b1" />
      <circle cx="14" cy="13" r="3" fill="#fff7e7" />
    </>,
    '#ae5b5c',
  ),
  summer: glyph(
    <>
      <circle cx="14" cy="14" r="6.2" fill="#f8c15b" />
      <path d="M14 1v4m0 18v4M1 14h4m18 0h4M5 5l2.7 2.7m12.6 12.6L23 23M5 23l2.7-2.7M20.3 7.7 23 5" />
    </>,
    '#ad620a',
  ),
  autumn: glyph(
    <>
      <path d="M7 21C0 6 17 10 23 3c2 17-3 21-16 18Z" fill="#eeb487" />
      <path d="M3 25 19 11m-5 5h4" />
    </>,
    '#954921',
  ),
  all: glyph(
    <>
      <path d="M14 3a11 11 0 0 1 11 11H14z" fill="#f3ce81" />
      <path d="M3 14A11 11 0 0 1 14 3v11z" fill="#f2c6bd" />
      <path d="M14 25a11 11 0 0 1-11-11h11z" fill="#bed5e5" />
      <path d="M25 14a11 11 0 0 1-11 11V14z" fill="#d8c59a" />
    </>,
    '#78614e',
  ),
  cotton: glyph(
    <>
      <path d="M14 17C9 15 3 16 3 10.3a5.1 5.1 0 0 1 5.9-5 5.95 5.95 0 0 1 10.55.2A5.2 5.2 0 0 1 25 10.7c0 5.6-6.5 5.9-11 6.3Z" fill="#fffaf0" />
      <path d="M9 10a5 5 0 0 0-3.5 4.5m13-5a5.6 5.6 0 0 1 4 5" />
      <path d="M14 25v-5M4 15c1 5 5.5 7 10 6 5 0 8-1 10-6-4.5.4-7.4 1.7-10 5-2.5-3.3-6.4-4.9-10-5Z" fill="#bec49b" />
      <path d="M14 20c-2-1.5-2.1-4.5 0-8 2.4 3.3 2.6 6 0 8Z" fill="#e6d4b2" />
    </>,
  ),
  denim: glyph(
    <>
      <path d="M5 4h18l-1 16-8 4-8-4-1-16Z" fill="#e3ebf4" />
      <path d="M5 9h18M6 13c4 0 6 1 8 4 2-3 5-4 8-4" />
    </>,
  ),
  knit: glyph(
    <>
      <circle cx="13" cy="14" r="10" fill="#f4e0d3" />
      <path d="M6 7c8 2 12 7 14 14M4 10c8 2 11 7 13 13M8 22c0-3 1-5 4-8m-8 4c.7-2.6 2.7-5.4 5.3-6.3M14 10c.7-2 2-3 4-4M17 13c.8-2 2-3 4-4m-4 14q5-2 9 1" />
    </>,
  ),
  wool: glyph(
    <>
      <path fill="#f0e6d7" d="M7 16a4.6 4.6 0 0 1-3-8.6A4.5 4.5 0 0 1 10 4a5.4 5.4 0 0 1 8-.4A5.3 5.3 0 0 1 24 8a4.6 4.6 0 0 1-3 8" />
      <path fill="#fff5eb" d="M8 12q-1 14 6 14t6-14q-2 1-3-1-2 3-5 0-2 2-4 1Z" />
      <path d="M7 13q-6 1-4 5 3 0 4-2m14-3q6 1 4 5-3 0-4-2m-10 1v.5m6-.5v.5m-4 4 1 1 1-1" />
    </>,
  ),
  leather: glyph(
    <>
      <path d="m11 3 6 0c0 3 3 5 6.5 4L25 11c-5 1.5-6 6-2.5 10l-4 3c-3-3-6-3-9 0l-4-3C9 17 8 12.5 3 11l1.5-4c3.5 1 6.5-1 6.5-4Z" fill="#e6c7a9" />
      <path d="M12 11h4m-4 4h4" />
    </>,
  ),
  light: glyph(
    <>
      <path d="M6 21C5 10 14 3 25 3c0 3-1 6-3 8.5l-4 .9 2.4 1.5C17 20 11 21 6 21Z" fill="#f3c0ab" />
      <path d="M2.5 25C8 18 11.3 14 19.5 8.3M10.5 16l.3-3.2M10.5 16h3.3" />
    </>,
  ),
  storage: glyph(
    <>
      <rect x="4" y="3" width="20" height="20" rx="2.4" />
      <path d="M14 3v20M7 23v2m14-2v2M11 12v3m6-3v3" />
    </>,
  ),
  winter: <Snowflake size="100%" strokeWidth={1.65} color="#407593" />,
  linen: <Wheat size="100%" strokeWidth={1.65} />,
  synthetic: <Layers2 size="100%" strokeWidth={1.65} />,
  other: <CircleEllipsis size="100%" strokeWidth={1.65} />,
  unknown: <CircleHelp size="100%" strokeWidth={1.65} />,
  medium: <Thermometer size="100%" strokeWidth={1.65} />,
  heavy: <ThermometerSun size="100%" strokeWidth={1.65} />,
  brand: <Tag size="100%" strokeWidth={1.65} />,
  tags: <Hash size="100%" strokeWidth={1.65} />,
}

const offsets = [-18, 12, -6, 23, -25, 4, 16, -13]

function particle(name: RegistrationIconName, index: number) {
  switch (name) {
    case 'winter':
      return index % 2
        ? <circle r="1.65" fill="#f4fcff" stroke="#77aacc" strokeWidth=".9" />
        : <path d="M0-3.6v7.2m-3.1-5.4 6.2 3.6m0-3.6-6.2 3.6" stroke="#5496be" strokeWidth="1.3" strokeLinecap="round" />
    case 'summer':
      return <path d="M0-3.7v7.4" stroke={index % 2 ? '#ffbe39' : '#e99920'} strokeWidth="2.1" strokeLinecap="round" />
    case 'spring':
      return <path d="M0 4C-8-1-3-6 0-3 4-6 6 0 0 4Z" fill={index % 2 ? '#f2a5b5' : '#e28287'} />
    case 'autumn':
      return <path d="M-3 4Q-5-2 3-5Q6 3-3 4Z" fill={index % 2 ? '#d68040' : '#c3572c'} />
    case 'cotton':
    case 'wool':
      return <path d="M-3 2Q-6-1-2-2Q0-6 2-2Q6-1 3 2Q0 4-3 2Z" fill="#fffcf6" stroke="#9e9e73" />
    case 'light':
    case 'medium':
    case 'heavy':
      return <path d="M0 5C-5 1 5 0 0-5" fill="none" stroke="#c87951" strokeWidth="1.5" strokeLinecap="round" />
    default:
      return <path d="M0-4Q1-1 4 0Q1 1 0 4Q-1 1-4 0Q-1-1 0-4" fill={name === 'all' ? ['#de8692', '#ecaf3e', '#ba622f', '#4c9bc6'][index % 4] : 'currentColor'} />
  }
}

/** 아래로 흐르는 입자는 바람이 방향을 바꿀 때 부드럽게 감속하고, 잎은 눈발보다 더 크게 흔들린다. */
function fallingFrames(index: number, snow: boolean) {
  const start = -27 + index % 3 * 4
  const side = index % 2 ? 1 : -1
  return Array.from({ length: 13 }, (_, step) => {
    const t = step / 12
    const wave = Math.sin(t * Math.PI * 2 + index * 0.8)
    const x = offsets[index] + wave * (snow ? 3.5 : 6)
    const y = start + t * (21 - start)
    const scale = .35 + .65 * Math.sin(t * Math.PI)
    const angle = side * (140 * t + wave * 20)
    return {
      opacity: Math.min(.92, t * 4, (1 - t) * 3),
      transform: `translate(${x}px, ${y}px) rotate(${angle}deg) scale(${scale})`,
    }
  })
}

/** 햇살은 시계 방향으로 퍼지고, 소재와 보온감은 아이콘 주변에서 결이나 온기가 흩어진다. */
function animateParticle(el: Element, index: number, name: RegistrationIconName) {
  if (name === 'summer') {
    const angle = index * 45 - 90
    return el.animate([
      { opacity: 0, transform: `rotate(${angle}deg) translateY(-9px) scaleY(.3)` },
      { opacity: 1, transform: `rotate(${angle}deg) translateY(-18px) scaleY(1.3)`, offset: .4 },
      { opacity: 0, transform: `rotate(${angle}deg) translateY(-30px) scaleY(.25)` },
    ], { duration: 445, delay: index * 39, easing: 'cubic-bezier(.16,.65,.54,1)' })
  }

  if (name === 'winter' || name === 'autumn' || name === 'spring') {
    const winter = name === 'winter'
    return el.animate(fallingFrames(index, winter), {
      duration: (winter ? 830 : 665) + index % 3 * 80,
      delay: index * 43,
    })
  }

  const x = offsets[index]
  const side = index % 2 ? 1 : -1
  const angle = index * 72 - 38
  const rising = name === 'cotton' || name === 'wool' || name === 'light' || name === 'medium' || name === 'heavy'
  return el.animate([
    { opacity: 0, transform: rising ? `translate(${x}px, 5px) scale(.25)` : `rotate(${angle}deg) translateY(-9px) scale(.25)` },
    { opacity: .9, transform: rising ? `translate(${x + side * 3}px, -11px) scale(1)` : `rotate(${angle}deg) translateY(-18px) scale(1)`, offset: .45 },
    { opacity: 0, transform: rising ? `translate(${x}px, -27px) scale(.4)` : `rotate(${angle}deg) translateY(-30px) scale(.35)` },
  ], { duration: 580, delay: index * 40 })
}

/** 계절을 누르거나 소재·보온감을 확인하고 변경할 때 아이콘 주변에 짧은 효과를 낸다. */
export function RegistrationIcon({ name, size = 25, compact = false, animated = true, playOnOpen = false }: RegistrationIconProps) {
  const effectsRef = useRef<SVGSVGElement>(null)
  const previous = useRef(name)
  const count = name === 'winter' || name === 'summer' ? 8 : 5

  useEffect(() => {
    const layer = effectsRef.current
    const changed = previous.current !== name
    previous.current = name
    const button = layer?.closest('button')
    if (!layer || !button || !animated) return

    let running: Animation[] = []
    const play = () => {
      running.forEach((animation) => animation.cancel())
      if (!layer.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      running = Array.from(layer.children, (el, index) => animateParticle(el, index, name))
      if (compact) running.forEach((animation) => { animation.playbackRate = 1.6 })
    }

    if (changed || playOnOpen) play()
    button.addEventListener('click', play)
    return () => {
      button.removeEventListener('click', play)
      running.forEach((animation) => animation.cancel())
    }
  }, [animated, compact, name, playOnOpen])

  return (
    <span className="registration-icon" style={{ width: size, height: size }} aria-hidden="true">
      {icons[name]}
      {animated && (
        <svg className="registration-icon-effects" ref={effectsRef} viewBox={compact ? '-50 -50 100 100' : '-32 -32 64 64'}>
          {offsets.slice(0, count).map((x, index) => (
            <g key={x}>{particle(name, index)}</g>
          ))}
        </svg>
      )}
    </span>
  )
}
