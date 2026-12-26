import { ApolloServer } from '@apollo/server'
import fastifyApollo, {
  fastifyApolloDrainPlugin,
} from '@as-integrations/fastify'
import cors from '@fastify/cors'
import Fastify from 'fastify'
import { createGraphQLContext, type GraphQLContext } from './graphql/context.js'
import { readWebSession } from './features/auth/webSession.js'
import { installRequestPolicy } from './graphql/requestPolicy.js'
import { resolvers } from './graphql/resolvers.js'
import { typeDefs } from './graphql/schema.js'
import { registerAdmobRoutes } from './features/preview-credits/admob.routes.js'

const GRAPHQL_BODY_LIMIT = 16 * 1024 * 1024

export async function buildApp() {
  // 전달 헤더는 운영자가 신뢰할 프록시 수를 명시한 환경에서만 사용한다.
  const hops = Number(process.env.TRUST_PROXY_HOPS ?? 0)
  if (!Number.isSafeInteger(hops) || hops < 0 || hops > 10) throw new Error('TRUST_PROXY_HOPS 설정을 확인해주세요.')
  const app = Fastify({
    trustProxy: hops || false,
    logger: true,
    bodyLimit: GRAPHQL_BODY_LIMIT,
  })

  app.addHook('onRequest', async (_request, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff')
    reply.header('Referrer-Policy', 'no-referrer')
    reply.header('X-Frame-Options', 'DENY')
  })
  const webOrigins = (process.env.WEB_ORIGIN ?? 'http://localhost:5173')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean)
    .map(value => {
      const url = new URL(value)
      if (!['http:', 'https:'].includes(url.protocol) || url.origin !== value.replace(/\/$/, '')) {
        throw new Error('WEB_ORIGIN에는 웹 출처만 지정해주세요.')
      }
      return url.origin
    })
  await app.register(cors, {
    origin: [...webOrigins, 'https://closet.native'],
    credentials: true,
  })

  app.get('/health', async () => ({
    service: 'closet-api',
    status: 'ok',
    graphql: '/graphql',
  }))

  const apollo = new ApolloServer<GraphQLContext>({
    typeDefs,
    resolvers,
    csrfPrevention: true,
    includeStacktraceInErrorResponses: false,
    parseOptions: { maxTokens: 4000 },
    plugins: [fastifyApolloDrainPlugin(app), installRequestPolicy(app)],
  })

  await registerAdmobRoutes(app)

  await apollo.start()
  await app.register(fastifyApollo(apollo), {
    path: '/graphql',
    method: ['POST', 'OPTIONS'],
    context: async (request, reply) =>
      createGraphQLContext(request.headers.authorization, request.ip, readWebSession(request, reply, webOrigins)),
  })

  return app
}
