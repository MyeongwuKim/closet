/** 옷 분류·사이즈표와 코디 추천이 동일한 모델 설정을 쓰도록 요청 옵션과 캐시 식별값을 제공한다. */
export function getOpenAiRequestConfig() {
  return {
    model: process.env.OPENAI_MODEL?.trim() || 'gpt-6-luna',
    reasoning: { effort: 'low' as const },
  }
}
