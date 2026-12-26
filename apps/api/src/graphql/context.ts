import type { WebSession } from '../features/auth/webSession.js'
import type { ViewerRecord } from '../features/user/user.repository.js'
import { authService } from '../features/auth/auth.service.js'

export interface GraphQLContext {
  clientIp?: string
  accessToken?: string
  webSession?: WebSession
  getViewer: () => Promise<ViewerRecord>
}

function readBearerToken(authorization?: string) {
  if (!authorization?.startsWith('Bearer ')) return undefined
  return authorization.slice('Bearer '.length).trim() || undefined
}

export function createGraphQLContext(authorization?: string, clientIp?: string, webSession?: WebSession): GraphQLContext {
  const bearer = readBearerToken(authorization)
  const accessToken = authorization === undefined ? webSession?.token : bearer
  let viewerPromise: Promise<ViewerRecord> | undefined

  return {
    accessToken,
    clientIp,
    webSession,
    getViewer: () => {
      viewerPromise ??= authService.getViewer(accessToken).then(viewer => {
        // 이전 브라우저 세션은 실제 인증이 끝난 경우에만 같은 만료 시각의 서버 세션으로 전환한다.
        if (bearer && webSession) webSession.issue(bearer)
        return viewer
      })
      return viewerPromise
    },
  }
}
