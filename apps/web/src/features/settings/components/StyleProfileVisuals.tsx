import { useMemo } from 'react'
import type { BodyBuild, Gender, PreferredFit } from '../stores/useStyleProfileStore'
import { bodyBuildOptions, detailedBodyFields, genderOptions, validMeasurement, type BodyMeasurements, type DetailedBodyKey } from '../utils/styleProfileFields'

import { profileSilhouetteGeometry, type ProfileSilhouetteGeometry } from '../utils/profileSilhouetteGeometry'
import { useAnimatedProfileGeometry } from '../hooks/useAnimatedProfileGeometry'

interface SilhouetteProps {
  bodyBuild: BodyBuild | null
  measurements: BodyMeasurements
  height?: number | null
}

/** 입력값에 따라 움직이는 미리보기와 고정 측정 가이드에 같은 참고 도식 좌표를 사용한다. */
function silhouetteDrawing(geometry: ProfileSilhouetteGeometry) {
  const mid = 68
  const { shoulder, chest, waist, hip, thigh, waistY, hipY, crotchY, thighY, kneeY } = geometry
  const arm = Math.max(shoulder, chest, waist) + 14
  const thighOuter = 3 + thigh * 2
  const ankle = Math.max(8, Math.min(13, thigh + 2))
  const x = (offset: number) => mid + offset
  const outline = `
    M62 31 V36 Q${x(-shoulder)} 38 ${x(-shoulder)} 42
    Q${x(-arm + 5)} 49 ${x(-arm)} 92 L${x(-arm + 7)} 95 L${x(-chest - 3)} 62
    Q${x(-chest)} 65 ${x(-waist)} ${waistY} Q${x(-hip)} ${hipY - 5} ${x(-hip)} ${hipY}
    Q${x(-thighOuter)} ${thighY} ${x(-thighOuter + 2)} ${kneeY} L${x(-ankle - 8)} 156 L${x(-ankle - 9)} 160
    H${x(-6)} L${x(-3)} ${kneeY} Q${x(0)} ${crotchY + 4} ${x(0)} ${crotchY}
    Q${x(0)} ${crotchY + 4} ${x(3)} ${kneeY} L${x(6)} 160 H${x(ankle + 9)} L${x(ankle + 8)} 156
    L${x(thighOuter - 2)} ${kneeY} Q${x(thighOuter)} ${thighY} ${x(hip)} ${hipY}
    Q${x(hip)} ${hipY - 5} ${x(waist)} ${waistY} Q${x(chest)} 65 ${x(chest + 3)} 62
    L${x(arm - 7)} 95 L${x(arm)} 92 Q${x(arm - 5)} 49 ${x(shoulder)} 42 Q${x(shoulder)} 38 74 36 V31 Z
  `
  const markers: Array<{ key: DetailedBodyKey; x1: number; x2: number; y1: number; y2: number }> = [
    { key: 'shoulderWidthCm', x1: x(-shoulder), x2: x(shoulder), y1: 42, y2: 42 },
    { key: 'chestCircumferenceCm', x1: x(-chest), x2: x(chest), y1: 58, y2: 58 },
    { key: 'waistCircumferenceCm', x1: x(-waist), x2: x(waist), y1: waistY, y2: waistY },
    { key: 'hipCircumferenceCm', x1: x(-hip), x2: x(hip), y1: hipY, y2: hipY },
    { key: 'thighCircumferenceCm', x1: x(-thighOuter + 1), x2: x(-2), y1: thighY, y2: thighY },
    { key: 'inseamCm', x1: x(2), x2: x(6), y1: crotchY, y2: 155 },
  ]
  return { outline, markers, hipLine: `M${x(-hip)} ${hipY}H${x(hip)}` }
}

/** 선택한 체형과 유효한 입력 치수의 상대적인 비율을 제한된 옷 입은 도식으로 표현한다. */
export function ProfileSilhouette({ bodyBuild, measurements, height }: SilhouetteProps) {
  const target = useMemo(() => profileSilhouetteGeometry(bodyBuild, measurements, height), [bodyBuild, measurements, height])
  const { geometry, animating } = useAnimatedProfileGeometry(target)
  const { outline, markers, hipLine } = silhouetteDrawing(geometry)
  const { verticalScale } = geometry
  return <svg viewBox="0 -16 128 188" className="profile-silhouette" aria-hidden="true" data-body-build={bodyBuild ?? 'unspecified'} data-geometry-animating={animating}>
    <g data-profile-proportions="" transform={`translate(0 ${160 * (1 - verticalScale)}) scale(1 ${verticalScale})`}>
      <g className="profile-height-guide">
        <path d="M11 5v155M7 5h8M7 160h8" />
        {height != null && <text x="7" y="83" textAnchor="middle" transform="rotate(-90 7 83)">{height}cm</text>}
      </g>
      <g className="profile-body-outline">
        <ellipse cx="68" cy="17" rx="11" ry="14" />
        <path d={outline} data-silhouette-outline="" />
        <path d={hipLine} fill="none" />
      </g>
      {markers.map(marker => {
        const field = detailedBodyFields.find(entry => entry.key === marker.key)!
        const value = validMeasurement(measurements[marker.key], field.min, field.max)
        return <g key={marker.key} className="profile-measure-marker" data-measurement={marker.key} data-filled={value !== null}>
          <line x1={marker.x1} x2={marker.x2} y1={marker.y1} y2={marker.y2} />
        </g>
      })}
    </g>
  </svg>
}

const guideGeometry = profileSilhouetteGeometry('average', {
  chestCircumferenceCm: '', waistCircumferenceCm: '', hipCircumferenceCm: '', thighCircumferenceCm: '', shoulderWidthCm: '', inseamCm: '',
})
const guideDrawing = silhouetteDrawing(guideGeometry)
const guideViewBoxes: Record<DetailedBodyKey, string> = {
  chestCircumferenceCm: '24 31 88 59',
  waistCircumferenceCm: '30 57 76 56',
  hipCircumferenceCm: '32 74 72 48',
  thighCircumferenceCm: '31 91 74 53',
  shoulderWidthCm: '19 8 98 78',
  inseamCm: '33 92 72 70',
}

/** 치수의 위치를 알려주는 고정 도식이다. 사용자의 입력값이나 실제 체형을 역산하지 않는다. */
export function StyleProfileMeasurementGuide({ measurement }: { measurement: DetailedBodyKey }) {
  const marker = guideDrawing.markers.find(({ key }) => key === measurement)!
  const isLength = measurement === 'shoulderWidthCm' || measurement === 'inseamCm'
  return <svg viewBox={guideViewBoxes[measurement]} className="style-profile-measure-guide" aria-hidden="true" data-guide-measurement={measurement}>
    <g className="profile-body-outline">
      <ellipse cx="68" cy="17" rx="11" ry="14" />
      <path d={guideDrawing.outline} />
      <path d={guideDrawing.hipLine} fill="none" />
    </g>
    <g className="style-profile-guide-line" data-length={isLength}>
      <line x1={marker.x1} x2={marker.x2} y1={marker.y1} y2={marker.y2} />
      {isLength && (measurement === 'shoulderWidthCm' ? <>
        <path d={`M${marker.x1} ${marker.y1 - 4}v8M${marker.x2} ${marker.y2 - 4}v8`} />
      </> : <path d={`M${marker.x1 - 4} ${marker.y1}h8M${marker.x2 - 4} ${marker.y2}h8`} />)}
    </g>
  </svg>
}

interface PreviewProps {
  gender: Gender | null
  bodyBuild: BodyBuild | null
  heightCm: string
  weightKg: string
  measurements: BodyMeasurements
}

/** 폼에 입력한 값을 즉시 읽어 보여주되 비어 있는 값이나 범위 밖 값은 만들어 내지 않는다. */
export function StyleProfilePreview({ gender, bodyBuild, heightCm, weightKg, measurements }: PreviewProps) {
  const height = validMeasurement(heightCm, 100, 250)
  const weight = validMeasurement(weightKg, 30, 250)
  const bodyLabel = bodyBuildOptions.find(option => option.value === bodyBuild)?.label
  const genderLabel = genderOptions.find(option => option.value === gender)?.label
  const summary = [height !== null ? `${height}cm` : null, bodyLabel ? `${bodyLabel} 체형` : null].filter(Boolean).join(' · ')
  const secondary = [genderLabel, weight !== null ? `${weight}kg` : null].filter(Boolean).join(' · ')

  return <section className="style-profile-preview" aria-label="입력 정보 미리보기">
    <div className="style-profile-preview-copy">
      <h2>입력 정보 미리보기</h2>
      <strong>{summary || '아직 입력한 체형·키 정보가 없어요'}</strong>
      {secondary && <p className="style-profile-preview-values">{secondary}</p>}
      <p className="style-profile-illustration-note">입력한 치수에 따라 예시 비율이 달라져요. 실제 체형이나 피팅 결과는 아니에요.</p>
    </div>
    <ProfileSilhouette bodyBuild={bodyBuild} measurements={measurements} height={height} />
  </section>
}

/** 같은 옷의 여유 정도를 비교하기 위한 선호 핏 예시다. 치수 계산이나 실제 착용 결과는 아니다. */
export function FitIllustration({ fit }: { fit: PreferredFit }) {
  const paths: Record<PreferredFit, string> = {
    wide: 'M20 5l-8 4L2 19l9 8 5-5v18h26V22l5 5 9-8L46 9l-8-4c-3 7-15 7-18 0Z',
    regular: 'M21 5l-7 4L5 19l8 7 5-5v19h22V21l5 5 8-7L44 9l-7-4c-3 7-13 7-16 0Z',
    skinny: 'M22 5l-7 4-8 10 7 6 5-5 2 8-1 12h18l-1-12 2-8 5 5 7-6-8-10-7-4c-3 7-11 7-14 0Z',
  }
  return <svg viewBox="0 0 58 45" className="style-profile-fit-illustration" aria-hidden="true"><path d={paths[fit]} /></svg>
}
