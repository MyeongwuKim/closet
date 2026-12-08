import type { BodyBuild, Gender, PreferredFit, StyleProfile } from '../stores/useStyleProfileStore'

export const genderOptions: Array<{ label: string; value: Gender }> = [
  { label: '남성', value: 'male' },
  { label: '여성', value: 'female' },
]

export const bodyBuildOptions: Array<{ label: string; value: BodyBuild }> = [
  { label: '슬림', value: 'slim' },
  { label: '보통', value: 'average' },
  { label: '근육형', value: 'athletic' },
  { label: '큰 체격', value: 'broad' },
]

export const fitOptions: Array<{ label: string; description: string; value: PreferredFit }> = [
  { label: '여유롭게', description: '여유 있는 핏', value: 'wide' },
  { label: '기본', description: '기본 핏', value: 'regular' },
  { label: '슬림하게', description: '몸에 가까운 핏', value: 'skinny' },
]

export type DetailedBodyKey = keyof Pick<StyleProfile, 'chestCircumferenceCm' | 'waistCircumferenceCm' | 'hipCircumferenceCm' | 'thighCircumferenceCm' | 'shoulderWidthCm' | 'inseamCm'>
export type BodyMeasurements = Record<DetailedBodyKey, string>

export const detailedBodyFields: Array<{
  key: DetailedBodyKey
  label: string
  placeholder: string
  min: number
  max: number
  description: string
}> = [
  { key: 'chestCircumferenceCm', label: '가슴둘레', placeholder: '90', min: 40, max: 200, description: '가슴의 가장 넓은 부분을 한 바퀴' },
  { key: 'waistCircumferenceCm', label: '허리둘레', placeholder: '72', min: 40, max: 200, description: '자연스러운 허리 위치를 한 바퀴' },
  { key: 'hipCircumferenceCm', label: '엉덩이둘레', placeholder: '94', min: 40, max: 200, description: '엉덩이의 가장 넓은 부분을 한 바퀴' },
  { key: 'thighCircumferenceCm', label: '허벅지둘레', placeholder: '70', min: 20, max: 150, description: '한쪽 허벅지의 윗부분을 한 바퀴' },
  { key: 'shoulderWidthCm', label: '어깨너비', placeholder: '42', min: 20, max: 80, description: '양쪽 어깨 끝 사이 길이' },
  { key: 'inseamCm', label: '인심', placeholder: '76', min: 40, max: 130, description: '가랑이에서 발목까지 안쪽 길이' },
]

/** 입력 중인 범위 밖 값은 예시 그림에 확정된 치수처럼 표시하지 않는다. */
export function validMeasurement(value: string, min: number, max: number) {
  const number = Number(value)
  return value.trim() && Number.isFinite(number) && number >= min && number <= max ? number : null
}
