import { GraphQLError, Kind, type DocumentNode, type SelectionSetNode } from 'graphql'
import type { ApolloServerPlugin } from '@apollo/server'
import type { FastifyInstance } from 'fastify'
import type { GraphQLContext } from './context.js'
import { reserveLimit } from '../lib/requestLimits.js'

const costlyFields = new Set([
  'classifyWardrobeImage', 'removeWardrobeImageBackground', 'analyzeGarmentSizeChart',
  'outfitRecommendation', 'todayOutfitRecommendation', 'startOutfitPreview', 'generateOutfitPreview',
])

/** 별칭은 실제 필드명으로 분류하고 같은 조각을 여러 번 사용한 경우에도 매번 비용을 계산한다. */
export function operationCost(document: DocumentNode, root: SelectionSetNode) {
  const fragments = new Map<string, SelectionSetNode>()
  for (const definition of document.definitions) {
    if (definition.kind === Kind.FRAGMENT_DEFINITION) fragments.set(definition.name.value, definition.selectionSet)
  }
  let fields = 0
  let roots = 0
  let login = 0
  let costly = 0
  const reject = () => new GraphQLError('한 번에 요청한 항목이 너무 많아요.', {
    extensions: { code: 'QUERY_LIMIT_EXCEEDED', http: { status: 400 } },
  })
  function count(set: SelectionSetNode, depth: number, nesting: number) {
    if (depth > 12 || nesting > 30) throw reject()
    for (const node of set.selections) {
      if (++fields > 500) throw reject()
      if (node.kind === Kind.FIELD) {
        if (depth === 1) {
          if (++roots > 12) throw reject()
          if (node.name.value === 'testLogin' && ++login > 1) throw reject()
          if (costlyFields.has(node.name.value) && ++costly > 1) throw reject()
        }
        if (node.selectionSet) count(node.selectionSet, depth + 1, nesting + 1)
      } else {
        const child = node.kind === Kind.INLINE_FRAGMENT ? node.selectionSet : fragments.get(node.name.value)
        if (!child) throw reject()
        count(child, depth, nesting + 1)
      }
    }
  }
  count(root, 1, 1)
  return { roots, login, costly }
}

const message = '요청이 많아요. 잠시 후 다시 시도해주세요.'
const rateCode = 'RATE_LIMITED'

export function installRequestPolicy(app: FastifyInstance): ApolloServerPlugin<GraphQLContext> {
  app.addHook('onRequest', async (request, reply) => {
    if (request.routeOptions.url !== '/graphql' || request.method !== 'POST') return
    reply.header('Cache-Control', 'no-store')
    try {
      if (await reserveLimit('ip', request.ip)) return
    } catch {
      return reply.code(503).send({ errors: [{ message: '잠시 후 다시 시도해주세요.', extensions: { code: 'LIMIT_STORAGE_UNAVAILABLE' } }] })
    }
    return reply.code(429).header('Retry-After', '60').send({ errors: [{ message, extensions: { code: rateCode } }] })
  })
  app.addHook('preValidation', async (request, reply) => {
    if (request.routeOptions.url !== '/graphql' || request.method !== 'POST') return
    // 사진은 variables에 들어가므로 문서 길이와 본문 한도를 분리한다.
    const query = (request.body as { query?: unknown } | null)?.query
    if (typeof query === 'string' && query.length > 65_536) {
      return reply.code(413).send({ errors: [{ message: '요청 문서가 너무 길어요.', extensions: { code: 'QUERY_LIMIT_EXCEEDED' } }] })
    }
  })
  return {
    async requestDidStart() {
      return {
        async didResolveOperation({ document, operation, contextValue }) {
          if (!operation) return
          const cost = operationCost(document, operation.selectionSet)
          const limited = () => new GraphQLError(message, {
            extensions: { code: rateCode, http: { status: 429, headers: new Map([['retry-after', '60']]) } },
          })
          if (cost.login && !await reserveLimit('loginIp', contextValue.clientIp ?? 'unknown')) throw limited()
          // 인증 완료 후에만 계정 단위로 차감한다. 여러 resolver가 같은 요청의 조회 결과를 공유한다.
          const getViewer = contextValue.getViewer
          let checked: ReturnType<typeof getViewer> | undefined
          contextValue.getViewer = () => checked ??= getViewer().then(async viewer => {
            if (!await reserveLimit('viewer', viewer.id, cost.roots)) throw limited()
            if (cost.costly && !await reserveLimit('costly', viewer.id)) throw limited()
            return viewer
          })
        },
      }
    },
  }
}
