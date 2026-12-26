import assert from 'node:assert/strict'
import test from 'node:test'
import { beginLoginAttempt } from './loginAttempts.js'

async function attempt(id: string, result: 'success' | 'failure' | 'error') {
  const settle = await beginLoginAttempt(id)
  await settle(result)
}

test('동시 요청과 인증 실패를 같은 한도에 포함하고, 만료 직전 차단해도 기간을 연장하지 않는다', async (t) => {
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const pending = await beginLoginAttempt('a')
  for (let i = 0; i < 4; i++) await attempt('a', 'failure')
  now += 600_000 - 1
  await assert.rejects(beginLoginAttempt('a'), { code: 'LOGIN_RATE_LIMITED' })
  await attempt('b', 'success')
  now++
  for (let i = 0; i < 5; i++) await attempt('a', 'failure')
  await pending('success')
  await assert.rejects(beginLoginAttempt('a'), { code: 'LOGIN_RATE_LIMITED' })
})

test('서버 오류는 한도를 소모하지 않고 인증 성공 후에는 실패 기록을 비운다', async () => {
  for (let i = 0; i < 4; i++) await attempt('c', 'failure')
  await attempt('c', 'error')
  await attempt('c', 'success')
  await attempt('c', 'success')
})
