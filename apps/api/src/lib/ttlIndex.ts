import { prisma } from './prisma.js'

/** db push가 먼저 일반 인덱스를 만들었어도 만료 필드의 TTL로 갱신한다. */
export async function ensureTtlIndex(collection: string, field: string, name: string) {
  try {
    await prisma.$runCommandRaw({ createIndexes: collection, indexes: [{ key: { [field]: 1 }, name, expireAfterSeconds: 0 }] })
  } catch (error) {
    if (!/IndexOptionsConflict|already exists with different|equivalent index already exists/i.test(String(error))) throw error
    await prisma.$runCommandRaw({ collMod: collection, index: { keyPattern: { [field]: 1 }, expireAfterSeconds: 0 } })
  }
}
