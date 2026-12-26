import { useMutation, useQueryClient } from '@tanstack/react-query'
import { clearAccessToken, getAccessToken, hasBrowserSessionChanged, setAccessToken, withSessionLock } from '../../../lib/auth'
import { confirmWebSession, graphqlRequest } from '../../../lib/graphql'
import { queryKeys } from '../../../lib/queryKeys'
import { syncNativeAuthSession } from '../../../native-bridge'
import type { ViewerProfile } from '../../settings/api/profileQueries'
import { useClosetStore } from '../../closet/stores/useClosetStore'
import { useLookbookStore } from '../../lookbook/stores/useLookbookStore'

export interface TestLoginVariables {
  loginId: string
  password: string
  displayName?: string
}

export function useTestLoginMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: TestLoginVariables) => withSessionLock(async () => {
      const native = window.ClosetNative
      const marker = native ? null : `web-session:${crypto.randomUUID()}`
      const data = await graphqlRequest<
        {
          testLogin: {
            accessToken?: string
            viewer: ViewerProfile
          }
        },
        { input: TestLoginVariables }
      >(
        `
          mutation TestLogin($input: TestLoginInput!) {
            testLogin(input: $input) {
              ${native ? 'accessToken' : ''}
              viewer {
                id displayName email isTemporary rediscoveryPushEnabled completionPushEnabled
                styleProfile {
                  gender bodyBuild heightCm weightKg
                  chestCircumferenceCm waistCircumferenceCm hipCircumferenceCm
                  thighCircumferenceCm
                  shoulderWidthCm inseamCm preferredFit preferredStyles
                }
                wearReminderPreferences {
                  enabled intervalDays combinationReminderEnabled itemReminderEnabled
                }
              }
            }
          }
        `,
        { input },
        undefined,
        marker ? { marker } : 'default',
      )
      const { accessToken, viewer } = data.testLogin
      if (native) {
        if (!accessToken) throw new Error('앱 로그인 정보를 확인해주세요.')
        // 앱은 보안 저장소 갱신이 성공한 후에만 웹에 세션 식별값을 남긴다.
        await native.setAuthSession(accessToken)
        setAccessToken(`native-session:${crypto.randomUUID()}`)
      } else if (marker) {
        await confirmWebSession(marker, viewer.id)
        if (hasBrowserSessionChanged()) throw new Error('로그인 계정이 바뀌었어요. 새로고침해주세요.')
        setAccessToken(marker)
      }
      return { viewer }
    }),
    onSuccess: ({ viewer }) => {
      if (hasBrowserSessionChanged()) return
      queryClient.clear()
      useClosetStore.getState().hydrateItems([])
      useLookbookStore.getState().hydrateOutfits([])
      queryClient.setQueryData(queryKeys.me, viewer)
    },
  })
}

export function useLogoutMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    onMutate: () => ({ token: getAccessToken() }),
    mutationFn: () =>
      withSessionLock(() => graphqlRequest<{ logout: boolean }>(
        'mutation Logout { logout }',
      )),
    onSettled: (_data, _error, _variables, session) => {
      if (getAccessToken() !== session?.token || hasBrowserSessionChanged()) return
      clearAccessToken()
      void syncNativeAuthSession(null)
      queryClient.clear()
      useClosetStore.getState().hydrateItems([])
      useLookbookStore.getState().hydrateOutfits([])
    },
  })
}
