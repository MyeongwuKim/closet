import { ServiceError } from '../../graphql/errors.js'
import { reserveLimit } from '../../lib/requestLimits.js'

/** 정규화한 ID별로 인증 전에 한 회를 예약한다. 실패는 유지하고 서버 오류는 횟수를 복구하며 성공 시 해당 기간을 종료한다. */
export async function beginLoginAttempt(loginId: string) {
  const settle = await reserveLimit('loginId', loginId)
  if (!settle) {
    throw new ServiceError('로그인 시도 횟수를 초과했어요. 잠시 후 다시 시도해주세요.', 'LOGIN_RATE_LIMITED')
  }
  return async (outcome: 'success' | 'failure' | 'error') => {
    if (outcome === 'success') await settle('reset')
    if (outcome === 'error') await settle('refund')
  }
}
