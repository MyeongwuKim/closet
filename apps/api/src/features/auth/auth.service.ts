import {
  randomBytes,
  scrypt,
  timingSafeEqual,
} from 'node:crypto'
import { ServiceError } from '../../graphql/errors.js'
import { pushDeviceRepository } from '../push/push.repository.js'
import { authRepository } from './auth.repository.js'
import { beginLoginAttempt } from './loginAttempts.js'
import { hashSessionToken } from './sessionToken.js'

const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000

export interface TestLoginInput {
  loginId: string
  password: string
  displayName?: string | null
}

const NEW_PASSWORD_MIN = 12

function deriveKey(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, (error, key) => error ? reject(error) : resolve(key))
  })
}

function normalizeLoginInput(input: TestLoginInput) {
  const loginId = input.loginId.trim().toLowerCase()
  const displayName = input.displayName?.trim() || loginId

  if (!/^[a-z0-9._-]{3,30}$/.test(loginId)) {
    throw new ServiceError(
      '테스트 ID는 영문, 숫자, 점, 밑줄, 하이픈으로 3~30자여야 해요.',
      'INVALID_TEST_LOGIN',
    )
  }
  if (input.password.length < 4 || input.password.length > 72) {
    throw new ServiceError(
      '비밀번호는 4~72자로 입력해주세요.',
      'INVALID_TEST_LOGIN',
    )
  }
  if (displayName.length > 30) {
    throw new ServiceError(
      '표시 이름은 30자 이하로 입력해주세요.',
      'INVALID_TEST_LOGIN',
    )
  }

  return { loginId, password: input.password, displayName }
}

/** 자동 가입 기본값은 로컬 개발과 지정된 개발 서비스에서만 켠다. */
function allowsTestSignup() {
  const configured = process.env.ALLOW_TEST_ACCOUNT_SIGNUP
  if (configured !== undefined) return configured.trim().toLowerCase() === 'true'
  if (process.env.K_SERVICE) return process.env.K_SERVICE === 'wearroom-api-dev'
  return process.env.NODE_ENV !== 'production'
}

/** 기존 계정은 종전 비밀번호로 검증한다. 신규 비밀번호 기준과 자동 가입 설정은 미등록 ID에만 적용한다. */
async function authenticate({ loginId, password, displayName }: ReturnType<typeof normalizeLoginInput>) {
  const account = await authRepository.findTestAccount(loginId)
  if (account) {
    const expectedHash = Buffer.from(account.passwordHash, 'hex')
    const receivedHash = await deriveKey(password, account.passwordSalt)
    if (expectedHash.length === receivedHash.length && timingSafeEqual(expectedHash, receivedHash)) {
      return authRepository.updateLastLogin(account.userId)
    }
  } else if (allowsTestSignup()) {
    if (Array.from(password.trim()).length < NEW_PASSWORD_MIN) {
      throw new ServiceError('새 계정의 비밀번호는 앞뒤 공백을 제외하고 12자 이상 입력해주세요.', 'INVALID_TEST_LOGIN')
    }
    const passwordSalt = randomBytes(16).toString('hex')
    return authRepository.createTestUser({
      loginId,
      displayName,
      passwordSalt,
      passwordHash: (await deriveKey(password, passwordSalt)).toString('hex'),
    })
  } else {
    // 자동 가입을 끈 환경에서도 계정 유무로 인증 처리 시간이 크게 달라지지 않게 한다.
    await deriveKey(password, randomBytes(16).toString('hex'))
  }
  throw new ServiceError('테스트 ID 또는 비밀번호가 맞지 않아요.', 'INVALID_TEST_CREDENTIALS')
}

export const authService = {
  async testLogin(input: TestLoginInput) {
    const normalized = normalizeLoginInput(input)
    const finish = await beginLoginAttempt(normalized.loginId)
    let viewer
    try {
      viewer = await authenticate(normalized)
    } catch (error) {
      await finish(error instanceof ServiceError && error.code === 'INVALID_TEST_CREDENTIALS' ? 'failure' : 'error')
      throw error
    }

    await finish('success')
    const accessToken = randomBytes(32).toString('base64url')
    await authRepository.createSession(
      viewer.id,
      hashSessionToken(accessToken),
      new Date(Date.now() + SESSION_DURATION_MS),
    )

    return { accessToken, viewer }
  },

  async getViewer(accessToken?: string) {
    if (!accessToken) {
      throw new ServiceError('로그인이 필요해요.', 'UNAUTHENTICATED')
    }

    const session = await authRepository.findSession(hashSessionToken(accessToken))
    if (!session || session.expiresAt.getTime() <= Date.now()) {
      if (session) await authRepository.deleteSession(session.tokenHash)
      throw new ServiceError('로그인 세션이 만료됐어요.', 'UNAUTHENTICATED')
    }

    // 인증 직후 탈퇴·다른 기기의 로그아웃으로 세션이 지워져도 사용 시각 갱신은 요청을 실패시키지 않는다.
    void authRepository.touchSession(session.id).catch(() => undefined)
    return session.user
  },

  async logout(accessToken?: string) {
    if (!accessToken) return
    const tokenHash = hashSessionToken(accessToken)
    await authRepository.deleteSession(tokenHash)
    await pushDeviceRepository.deleteForSession(tokenHash)
  },
}
