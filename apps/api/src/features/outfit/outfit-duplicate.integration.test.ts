import assert from 'node:assert/strict'
import test from 'node:test'
import { Prisma } from '@prisma/client'

test('동시에 저장한 같은 옷 조합은 코디북에 한 번만 남고 날짜 코디는 독립적으로 유지된다', {
  skip: !process.env.TEST_DATABASE_URL, timeout: 30000,
}, async (t) => {
  const url = process.env.TEST_DATABASE_URL!
  assert.match(new URL(url).pathname, /^\/closet_outfit_test_\d+$/)
  process.env.DATABASE_URL = url
  const { prisma } = await import('../../lib/prisma.js')
  const { outfitRepository } = await import('./outfit.repository.js')
  const { outfitService } = await import('./outfit.service.js')
  t.after(() => prisma.$disconnect())
  const inventory = await prisma.$runCommandRaw({ listCollections: 1, nameOnly: true }) as { cursor?: { firstBatch?: unknown[] } }
  assert.deepEqual(inventory.cursor?.firstBatch, [], '기존 데이터가 있는 DB는 사용하지 않습니다.')
  try {
    for (const model of Prisma.dmmf.datamodel.models) await prisma.$runCommandRaw({ create: model.dbName ?? model.name })
    const { id: userId } = await prisma.user.create({ data: { displayName: '코디 저장 테스트' } })
    const items = await Promise.all((['top', 'bottom'] as const).map((category) =>
      prisma.wardrobeItem.create({ data: { userId, name: category, category, seasons: ['spring'], classificationStatus: 'classified' } })))
    const itemIds = items.map(item => item.id)
    const input = { name: '봄 코디', style: 'casual', seasons: ['spring' as const],
      items: itemIds.map((wardrobeItemId, layerOrder) => ({ wardrobeItemId, layerOrder })) }

    // 두 요청 모두 사전 검사를 마친 상태에서 저장을 시작하도록 맞춘다.
    const create = outfitRepository.create
    let release!: () => void
    const ready = new Promise<void>(resolve => { release = resolve })
    let arrivals = 0
    const gate = t.mock.method(outfitRepository, 'create', async (data: Parameters<typeof create>[0]) => {
      if (++arrivals === 2) release()
      await ready
      return create(data)
    })
    const results = await Promise.allSettled([
      outfitService.create(userId, input),
      outfitService.create(userId, { ...input, name: '다른 이름', items: [...input.items].reverse() }),
    ])
    gate.mock.restore()
    const saved = await outfitRepository.findMany(userId, {})
    assert.equal(saved.length, 1)
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1)
    const rejected = results.find(result => result.status === 'rejected')
    assert.equal(rejected?.reason.code, 'DUPLICATE_OUTFIT')

    await outfitService.update(userId, saved[0]!.id, input)
    const day = await outfitService.createPlannerOnly(userId, { itemIds })
    assert.equal(day.plannerOnly, true)
    assert.equal((await outfitService.copyPlannerOutfitToLookbook(userId, day.id)).id, saved[0]!.id)
    assert.equal(await prisma.outfit.count({ where: { userId } }), 2)
  } finally {
    await prisma.$runCommandRaw({ dropDatabase: 1 })
  }
})
