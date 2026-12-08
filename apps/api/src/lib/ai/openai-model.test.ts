import assert from 'node:assert/strict'
import test from 'node:test'
import { getOpenAiRequestConfig } from './openai-model.js'

test('모델 환경 변수가 없거나 공백이면 Luna와 지원되는 low 추론을 사용한다', (t) => {
  const previous = process.env.OPENAI_MODEL
  t.after(() => {
    if (previous === undefined) delete process.env.OPENAI_MODEL
    else process.env.OPENAI_MODEL = previous
  })
  delete process.env.OPENAI_MODEL
  assert.deepEqual(getOpenAiRequestConfig(), { model: 'gpt-6-luna', reasoning: { effort: 'low' } })
  process.env.OPENAI_MODEL = '   '
  assert.equal(getOpenAiRequestConfig().model, 'gpt-6-luna')
  process.env.OPENAI_MODEL = ' gpt-6.1-terra '
  assert.deepEqual(getOpenAiRequestConfig(), { model: 'gpt-6.1-terra', reasoning: { effort: 'low' } })
})
