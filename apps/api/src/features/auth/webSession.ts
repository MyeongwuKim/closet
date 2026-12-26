import type { FastifyReply, FastifyRequest } from 'fastify'
import { GraphQLError } from 'graphql'

const sessionHeader = 'x-closet-web-session'
const markerPattern = /^web-session:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const loopbackHosts = new Set(['127.0.0.1', 'localhost', '[::1]'])

export interface WebSession {
  token?: string
  issue: (token: string) => void
  clear: () => void
}

/** 허용된 웹 출처의 JSON 요청만 쿠키를 사용한다. 브리지와 이전 앱의 Bearer 요청에는 쿠키를 적용하지 않는다. */
export function readWebSession(request: FastifyRequest, reply: FastifyReply, origins: readonly string[]): WebSession | undefined {
  const marker = request.headers[sessionHeader]
  if (marker === undefined) return undefined
  const origin = request.headers.origin
  if (!origin || !origins.includes(origin) || typeof marker !== 'string' || !markerPattern.test(marker)
    || request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new GraphQLError('웹 로그인 요청을 확인해주세요.', {
      extensions: { code: 'FORBIDDEN', http: { status: 403 } },
    })
  }

  // HTTPS에서는 호스트 전용 쿠키를 사용하고 다른 사이트에 있는 API도 해당 웹 세션으로만 호출한다.
  const local = request.protocol === 'http' && loopbackHosts.has(request.hostname) && loopbackHosts.has(new URL(origin).hostname)
  const name = local ? 'closet-session-local' : '__Host-closet-session'
  const scope = local ? 'Path=/graphql; SameSite=Lax' : 'Path=/; Secure; SameSite=None; Partitioned'
  const prefix = name + '=' + marker + '.'
  const value = request.headers.cookie?.split(';').map(part => part.trim()).find(part => part.startsWith(prefix))
  const token = value?.slice(prefix.length)
  return {
    token: token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : undefined,
    issue: accessToken => {
      reply.header('Set-Cookie', prefix + accessToken + '; Max-Age=2592000; HttpOnly; ' + scope)
    },
    clear: () => {
      if (value) reply.header('Set-Cookie', name + '=; Max-Age=0; HttpOnly; ' + scope)
    },
  }
}
