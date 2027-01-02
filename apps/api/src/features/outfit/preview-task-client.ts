import { GoogleAuth, OAuth2Client } from 'google-auth-library'

const googleIssuers = new Set(['accounts.google.com', 'https://accounts.google.com'])

/** ADC 토큰과 OIDC 검증용 인증서를 가져오는 시간도 요청 제한에 포함한다. */
async function bounded<T>(operation: Promise<T>) {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Google authentication timed out')), 5000)
  })
  try {
    return await Promise.race([operation, timeout])
  } finally {
    clearTimeout(timer)
  }
}

/** Cloud Tasks 등록에는 서버의 ADC를, 내부 HTTP 요청 검증에는 전용 호출 계정을 사용한다. */
export function createPreviewTaskClient(env: NodeJS.ProcessEnv) {
  const queue = env.PREVIEW_TASK_QUEUE
  const origin = env.PREVIEW_TASK_ORIGIN
  const serviceAccountEmail = env.PREVIEW_TASK_SERVICE_ACCOUNT
  if (!queue || !/^projects\/[a-z0-9-]+\/locations\/[a-z0-9-]+\/queues\/[\w-]+$/.test(queue) ||
      !origin || !/^https:\/\/[a-z0-9.-]+$/.test(origin) || !URL.canParse(origin) ||
      !serviceAccountEmail || !/^[a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com$/.test(serviceAccountEmail)) {
    throw new Error('Invalid preview task queue, HTTPS origin or service account')
  }
  const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] })
  const verifier = new OAuth2Client()

  return {
    /** 같은 복구 구간의 재등록은 이름으로 중복 제거한다. 본문에는 작업 번호만 담는다. */
    async enqueue(jobId: string, generation: number) {
      try {
        const token = await bounded(auth.getAccessToken())
        if (!token) throw new Error('Missing ADC token')
        const response = await fetch(`https://cloudtasks.googleapis.com/v2/${queue}/tasks`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          redirect: 'error',
          signal: AbortSignal.timeout(5000),
          body: JSON.stringify({
            task: {
              name: `${queue}/tasks/${jobId}-${generation}`,
              dispatchDeadline: '600s',
              httpRequest: {
                url: `${origin}/internal/preview/run`,
                httpMethod: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: Buffer.from(JSON.stringify({ jobId })).toString('base64'),
                oidcToken: { serviceAccountEmail, audience: origin },
              },
            },
          }),
        })
        if (response.ok) {
          await response.body?.cancel()
          return
        }
        const data = await response.json() as { error?: { status?: string } }
        if (response.status === 409 && data.error?.status === 'ALREADY_EXISTS') return
      } catch {
        // 인증 헤더와 응답 원문이 예외를 통해 기록되지 않도록 한다.
      }
      throw new Error('Preview task registration failed')
    },

    /** 서명·만료·대상 검증 후 지정한 Google 서비스 계정의 요청만 허용한다. */
    async authorize(header: string | undefined) {
      const token = /^Bearer (\S+)$/i.exec(header ?? '')?.[1]
      if (!token) return false
      try {
        const ticket = await bounded(verifier.verifyIdToken({ idToken: token, audience: origin }))
        const payload = ticket.getPayload()
        return !!payload && googleIssuers.has(payload.iss) && payload.aud === origin &&
          payload.email_verified === true && payload.email === serviceAccountEmail
      } catch {
        return false
      }
    },
  }
}
