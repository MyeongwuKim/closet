import type { FashionStylingAttributes } from '@closet/types'

/** GraphQL, 사진 분석 출력 스키마와 옷장 저장 검증이 같은 추천 속성 목록을 사용한다. */
type SingleCodes = Omit<FashionStylingAttributes, 'secondaryStyles' | 'designDescription' | 'designDetails'>
type StylingOptions = {
  [Field in keyof SingleCodes]-?: readonly NonNullable<SingleCodes[Field]>[]
} & { designDetails: readonly NonNullable<FashionStylingAttributes['designDetails']>[number][] }

export const stylingValues = {
  primaryStyle: [
    'minimal', 'classic', 'dandy', 'casual', 'smart_casual',
    'preppy', 'amekaji', 'workwear', 'military', 'street',
    'sporty', 'outdoor', 'cityboy', 'vintage', 'formal',
    'modern', 'gorpcore',
  ],
  designType: [
    'duffle_coat', 'balmacaan_coat', 'chesterfield_coat', 'trench_coat', 'peacoat',
    'blazer', 'trucker_jacket', 'harrington_jacket', 'field_jacket', 'safari_jacket',
    'bomber_jacket', 'coach_jacket', 'windbreaker', 'short_puffer', 'long_puffer',
    'insulation_jacket', 'quilted_jacket', 'biker_jacket', 'shearling_jacket', 'oxford_shirt',
    'polo_shirt', 'cardigan', 'sweatshirt', 'hoodie', 'cable_knit',
    'chinos', 'jeans', 'slacks', 'cargo_pants', 'joggers',
    'pleated_skirt', 'shirt_dress', 'loafers', 'derby_shoes', 'sneakers',
    'other',
  ],
  length: ['cropped', 'short', 'regular', 'long', 'maxi'],
  shoulderType: ['raglan', 'dropped', 'set_in'],
  designComplexity: ['simple', 'moderate', 'ornate'],
  visualWeight: ['light', 'medium', 'heavy'],
  logoVisibility: ['none', 'small', 'large'],
  colorComposition: ['solid', 'two_tone', 'multicolor'],
  designDetails: [
    'toggle_button', 'belted', 'double_breasted', 'single_breasted', 'notch_lapel',
    'peak_lapel', 'epaulet', 'drawcord', 'contrast_stitching', 'embroidery',
    'piping', 'pleating', 'ruching', 'ruffle', 'slit',
  ],
} as const satisfies StylingOptions

const { designDetails, ...singleValues } = stylingValues
const secondaryStyleLimit = 2
const detailLimit = 3
const descriptionLimit = 40

/** 기존 사진 분류 호출에 포함할 필드. 스타일을 확정할 수 없는 기본 옷은 미분류로 둔다. */
export const stylingSchema = {
  ...Object.fromEntries(Object.entries(singleValues).map(([key, values]) => [
    key, { type: ['string', 'null'], enum: [...values, null] },
  ])),
  secondaryStyles: { type: 'array', maxItems: secondaryStyleLimit, items: { type: 'string', enum: stylingValues.primaryStyle } },
  designDetails: { type: 'array', maxItems: detailLimit, items: { type: 'string', enum: designDetails } },
  designDescription: { type: ['string', 'null'], maxLength: descriptionLimit },
}

export const stylingGuide = [
  '사진에서 확인한 디자인에 가장 가까운 스타일을 primaryStyle에, 구별되는 보조 스타일을 secondaryStyles에 최대 두 개 기록하세요. 주 스타일이 모호하면 null과 빈 배열을 사용하고 같은 스타일을 반복하지 마세요. 착용 목적이나 착용자를 추정하지 마세요.',
  'designType은 세부 디자인이 명확할 때만 선택하세요. 목록 밖의 디자인이면 other를 선택하고 designDescription에 관찰한 특징만 한국어 40자 이내로 기록하세요. 그 외에는 설명을 null로 두세요.',
  'length는 상대적 기장, shoulderType은 어깨선 구조, designComplexity는 장식의 복잡도, visualWeight는 보온성과 별개로 보이는 무게감입니다. logoVisibility는 로고 크기, colorComposition은 전체 배색 구성이며 로고가 가려지면 none이 아닌 null입니다.',
  'designDetails에는 눈에 띄는 세부 구조를 최대 세 개까지 중복 없이 기록하세요. 후드, 포켓처럼 기존 분석 속성으로 이미 표현한 정보는 반복하지 마세요. 불명확하거나 해당하지 않으면 새 속성은 null, 목록은 빈 배열입니다.',
].join(' ')

function validList(list: unknown, choices: readonly string[], limit: number) {
  return list == null || (Array.isArray(list) && list.length <= limit &&
    new Set(list).size === list.length && list.every(value => choices.includes(value)))
}

/** 모델 응답과 클라이언트 입력 모두에서 중복 스타일과 비표준 설명의 오용을 막는다. */
export function validStylingAttributes(value: FashionStylingAttributes) {
  for (const key of Object.keys(singleValues) as Array<keyof typeof singleValues>) {
    const current = value[key]
    const allowed: readonly string[] = singleValues[key]
    if (current != null && !allowed.includes(current)) return false
  }
  const { primaryStyle, secondaryStyles, designDescription } = value
  if (!validList(secondaryStyles, stylingValues.primaryStyle, secondaryStyleLimit) ||
      !validList(value.designDetails, designDetails, detailLimit)) return false
  if (secondaryStyles?.length && (!primaryStyle || secondaryStyles.includes(primaryStyle))) return false
  return designDescription == null || (
    value.designType === 'other' && typeof designDescription === 'string' &&
    designDescription.length <= descriptionLimit && designDescription.trim().length > 0 &&
    !/[\p{Cc}\p{Cs}]/u.test(designDescription)
  )
}

/** 추천 입력에는 검증된 코드만 담고, 자유 서술과 비어 있는 값은 전달하지 않는다. */
export function pickStylingAttributes(value: unknown): FashionStylingAttributes {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const attributes = value as FashionStylingAttributes
  if (!validStylingAttributes(attributes)) return {}
  return Object.fromEntries(
    Object.entries(attributes).filter(([field, entry]) =>
      field !== 'designDescription' && Object.hasOwn(stylingSchema, field) &&
      entry != null && (!Array.isArray(entry) || entry.length > 0),
    ),
  )
}
