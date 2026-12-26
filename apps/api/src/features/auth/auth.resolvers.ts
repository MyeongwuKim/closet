import type { GraphQLContext } from '../../graphql/context.js'
import { toGraphQLError } from '../../graphql/errors.js'
import { toViewerResponse } from '../user/user.service.js'
import { authService, type TestLoginInput } from './auth.service.js'

export const authResolvers = {
  Mutation: {
    testLogin: async (
      _parent: unknown,
      { input }: { input: TestLoginInput },
      context: GraphQLContext,
    ) => {
      try {
        const result = await authService.testLogin(input)
        context.webSession?.issue(result.accessToken)
        return {
          accessToken: context.webSession ? '' : result.accessToken,
          viewer: toViewerResponse(result.viewer),
        }
      } catch (error) {
        throw toGraphQLError(
          error,
          '테스트 로그인에 실패했어요.',
          'TEST_LOGIN_FAILED',
        )
      }
    },
    logout: async (
      _parent: unknown,
      _args: unknown,
      context: GraphQLContext,
    ) => {
      try {
        await authService.logout(context.accessToken)
        context.webSession?.clear()
        return true
      } catch (error) {
        throw toGraphQLError(error, '로그아웃하지 못했어요.', 'LOGOUT_FAILED')
      }
    },
  },
}
