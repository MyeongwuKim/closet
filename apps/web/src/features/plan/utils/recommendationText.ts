import type { TodayOutfitRecommendation } from '@closet/types'

/** 저장된 AI 설명에 코드·반복 기호가 붙었으면 그 지점 이후를 제외한다. 정상 문구는 보존하며 원본 기록을 수정하지 않는다. */
export function cleanRecommendationText(value: string): string {
  const corruptionIndex = value.search(
    /\b(?:java|javax)\.[a-z][\w.]*|(?:[\][}{();]\s*){6,}|(?:[}\]]\s*){2,}|[}\]]\s*$|```/iu,
  )
  if (corruptionIndex < 0) return value.trim()

  return value
    .slice(0, corruptionIndex)
    .replace(/[\s"'`「」『』[\]{}();,:]+$/gu, '')
    .trim()
}

/** 채팅 요약의 첫 문장과 그 뒤의 설명을 나눈다. 상품명에 들어간 마침표는 유지한다. */
export function splitRecommendationSummary(summary: string) {
  const [lead, ...details] = summary.trim().replace(/(요[.?])\s+/gu, '$1\n').split('\n')
  return { lead, details }
}

/** 이전 서버와 저장 기록의 기본 추천 문구를 현재 화면 문구로 바꾼다. */
function formatRecommendationCopy(value: string, hasWeather = false): string {
  const text = cleanRecommendationText(value)
  // 이전 배색 문구에서도 상품명을 문장에 끼워 넣지 않고 비교한 순서만 복원한다.
  if (text === '위아래 밝기 차이가 커서 허리선이 또렷해 보여요.') return '상의와 하의의 밝기 대비'
  const pair = /^(?:같은 계열이어도 )?(.+) 쪽이 더 짙어서 (.+) 색이 한층 밝아 보여요\.$/u.exec(text)
  if (pair) return `${pair[2]} × ${pair[1]}`
  // 저장된 문장 중 이전 서버가 일괄로 붙인 질감·외출 안내만 뺀다. 개인 체감 기록은 보존한다.
  if (/^체감온도가 -?\d+(?:\.\d+)?°C라 (?:외출할 땐 .+까지 챙겨 입으세요|밖에서는 .+ 위에 .+까지 겹쳐 입어 보세요)\.$/u.test(text)) return ''
  if (/^체감 -?\d+(?:\.\d+)?°C(?:라 겉옷을 더해 보온을 챙겼어요|에 맞춰 .+ 위에 겉옷을 겹쳐 입는 구성이에요)\.$/u.test(text)) return ''
  if (/^단색 옷과 함께 입으면 .+에 있는 .+이 더 또렷하게 보여요\.$/u.test(text)) return ''
  return text
    .replace(/^(봄|여름|가을|겨울)에 입을 기본 구성을 골랐어요\./u, (_, season: string) =>
      hasWeather ? '날씨에 맞춰 옷을 골랐어요.' : `${season}에 입기 좋은 코디예요.`,
    )
    .replaceAll('무채색을 함께 사용해 새로운 색 계열이 늘어나는 것을 줄였어요.', '무채색을 섞어 전체 색감을 차분하게 맞췄어요.')
    .replaceAll('고른 옷들과 이 아이템의 대표색 사이에 밝기 대비가 있어요.', '밝은 색과 짙은 색을 함께 맞췄어요.')
}

/** 조회·복원한 추천의 제목·설명·조합 포인트만 정리한다. 옷 구성과 추천 조건은 그대로 유지하고 내용이 남지 않은 포인트는 표시하지 않는다. */
export function normalizeRecommendationText(
  recommendation: TodayOutfitRecommendation,
): TodayOutfitRecommendation {
  return {
    ...recommendation,
    headline: cleanRecommendationText(recommendation.headline) || '오늘의 추천 코디',
    summary: formatRecommendationCopy(recommendation.summary, Boolean(recommendation.weather)) || '내 옷장에서 함께 입을 구성을 골랐어요.',
    reasons: recommendation.reasons.map((reason) => formatRecommendationCopy(reason)).filter(Boolean),
  }
}
