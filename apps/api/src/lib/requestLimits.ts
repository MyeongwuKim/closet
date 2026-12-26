import { createHash, randomUUID } from 'node:crypto'
import type { PrismaClient } from '@prisma/client'
import { ServiceError } from '../graphql/errors.js'
import { prisma } from './prisma.js'
import { ensureTtlIndex } from './ttlIndex.js'

const limits = {
  ip: 1_200,
  loginIp: 30,
  viewer: 300,
  costly: 30,
  loginId: 5,
}
type Scope = keyof typeof limits
type Settlement = 'reset' | 'refund'
type Reservation = (action: Settlement) => Promise<void>
type Store = (scope: Scope, key: string, cost: number) => Promise<Reservation | null>

const period = (scope: Scope) => scope === 'loginId' ? 600_000 : 60_000
const collection = 'RequestLimit'

/** DB 없는 단위 테스트용이다. 서버 진입점에서는 수신을 시작하기 전에 공유 저장소로 교체한다. */
export function memoryLimits(capacity = 20_000): Store {
  type Entry = { expiresAt: number; used: number }
  const scopes = new Map<Scope, Map<string, Entry>>()
  return async (scope, key, cost) => {
    const now = Date.now()
    const entries = scopes.get(scope) ?? new Map<string, Entry>()
    scopes.set(scope, entries)
    for (const [id, entry] of entries) {
      if (entry.expiresAt > now) break
      entries.delete(id)
    }
    const current = entries.get(key)
    if (!current && entries.size >= capacity) return null
    const counter = current ?? { expiresAt: now + period(scope), used: 0 }
    if (counter.used + cost > limits[scope]) return null
    counter.used += cost
    entries.set(key, counter)
    return async action => {
      if (entries.get(key) !== counter) return
      if (action === 'refund') counter.used -= cost
      if (action === 'reset' || counter.used === 0) entries.delete(key)
    }
  }
}

/** 서버 시간으로 만료·잔여량·차감을 한 번에 결정한다. TTL 청소가 늦어도 기간이 지나면 새 한도가 적용된다. */
export function mongoLimits(db: Pick<PrismaClient, '$runCommandRaw'>): Store {
  return async (scope, key, cost) => {
    const id = createHash('sha256').update(scope + ':' + key).digest('hex')
    const reset = { $lte: [{ $ifNull: ['$expiresAt', '$$NOW'] }, '$$NOW'] }
    const next = { $add: ['$used', cost] }
    const result = await db.$runCommandRaw({
      findAndModify: collection, query: { _id: id }, upsert: true, new: true,
      update: [
        { $set: {
          generation: { $cond: [reset, randomUUID(), '$generation'] },
          expiresAt: { $cond: [reset, { $add: ['$$NOW', period(scope)] }, '$expiresAt'] },
          used: { $cond: [reset, 0, '$used'] },
        } },
        { $set: { accepted: { $lte: [next, limits[scope]] } } },
        { $set: { used: { $cond: ['$accepted', next, '$used'] } } },
      ],
    })
    const entry = result.value as { accepted?: boolean; generation?: string } | null
    if (typeof entry?.accepted !== 'boolean' || typeof entry.generation !== 'string') {
      throw new Error('요청 제한 저장소의 응답을 확인해주세요.')
    }
    if (!entry.accepted) return null

    // 성공 전에 시작한 인증의 지연 응답으로 다음 기간의 실패 기록을 지우지 않는다.
    return async action => {
      const query = { _id: id, generation: entry.generation, used: { $gte: cost } }
      if (action === 'reset') {
        await db.$runCommandRaw({ findAndModify: collection, query, remove: true })
      } else {
        await db.$runCommandRaw({
          findAndModify: collection, query,
          update: [{ $set: {
            used: { $subtract: ['$used', cost] },
            expiresAt: { $cond: [{ $eq: ['$used', cost] }, '$$NOW', '$expiresAt'] },
          } }],
        })
      }
    }
  }
}

let store = memoryLimits()

/** 시작 시 TTL 인덱스가 준비되지 않으면 요청을 받지 않는다. */
export async function installRequestLimitStorage() {
  await ensureTtlIndex(collection, 'expiresAt', 'request_limit_ttl')
  store = mongoLimits(prisma)
}

/** 저장소 장애는 제한 초과와 구분하며, 연결 정보나 내부 오류는 반환하지 않는다. */
export async function reserveLimit(scope: Scope, key: string, cost = 1) {
  try {
    return await store(scope, key, cost)
  } catch {
    throw new ServiceError('요청을 확인하지 못했어요. 잠시 후 다시 시도해주세요.', 'LIMIT_STORAGE_UNAVAILABLE')
  }
}
