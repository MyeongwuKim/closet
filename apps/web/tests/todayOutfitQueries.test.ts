import assert from 'node:assert/strict'
import test from 'node:test'
import type { Season, WardrobeItem } from '@closet/types'
import { OUTFIT_COLOR_RULES_VERSION } from '@closet/types/outfit-colors'
import { QueryClient } from '@tanstack/react-query'
import type { OutfitStyle } from '../src/constants/styleOptions'
import { getRecommendationCriteria, recommendationPreview } from '../src/features/plan/components/today-outfit-recommendation/selectionCriteria'
import { queryKeys } from '../src/lib/queryKeys'
import { cleanRecommendationText, normalizeRecommendationText } from '../src/features/plan/utils/recommendationText'
import {
  matchesTodayRecommendationBaseItem,
  readAllRecentTodayRecommendationHistory,
  readRecentTodayRecommendationHistory,
  readTodayRecommendationHistory,
  storeTodayRecommendation,
  type TodayRecommendationHistoryEntry,
} from '../src/features/plan/utils/todayRecommendationHistory'

class MemoryStorage {
  private readonly values = new Map<string, string>()

  get length() {
    return this.values.size
  }

  getItem(key: string) {
    return this.values.get(key) ?? null
  }

  key(index: number) {
    return [...this.values.keys()][index] ?? null
  }

  setItem(key: string, value: string) {
    this.values.set(key, value)
  }
}

function withStorage(run: (storage: MemoryStorage) => void) {
  const storage = new MemoryStorage()
  const originalWindow = globalThis.window
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: storage },
  })

  try {
    run(storage)
  } finally {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: originalWindow,
    })
  }
}

function createEntry(
  index: number,
  season: Season,
  style: OutfitStyle | null,
  baseItemId?: string,
): TodayRecommendationHistoryEntry {
  const item: WardrobeItem = {
    id: `item-${index}`,
    name: `추천 아이템 ${index}`,
    createdAt: '2026-08-20T00:00:00.000Z',
    category: 'top',
    additionalCategories: [],
    subcategory: '니트',
    classificationStatus: 'classified',
    colorName: '그레이',
    colorHex: '#888888',
    seasons: [season],
    tags: [],
    wearCount: 0,
  }

  return {
    id: `history-${index}`,
    createdAt: new Date(Date.UTC(2026, 7, 26, 0, index)).toISOString(),
    date: '2026-08-26',
    season,
    style,
    variation: index,
    ...(baseItemId !== undefined ? { baseItemId } : {}),
    recommendation: {
      date: '2026-08-26',
      season,
      ready: true,
      headline: `추천 ${index}`,
      summary: '추천 설명',
      style,
      items: baseItemId === undefined
        ? [item]
        : [{ ...item, id: baseItemId, name: '기준 아이템' }, item],
      reasons: [`추천 이유 ${index}`],
      profileSummary: [],
      model: 'test',
      source: 'fallback',
      colorSchemeApplied: true,
    },
  }
}

test('기존 추천 기록의 깨진 설명을 복원할 때 제거하고 원본·아이템은 보존한다', () => {
  withStorage((storage) => {
    const entry = createEntry(1, 'autumn', null)
    storeTodayRecommendation('viewer-1', entry.date, entry.season, entry.style, entry.variation, entry.recommendation)
    entry.colorRulesVersion = OUTFIT_COLOR_RULES_VERSION
    entry.recommendation.summary = '상하의 색을 연결했어요. 」java.lang.String;}}}}}}'
    entry.recommendation.reasons = ['여유로운 핏을 연결해요. }}}}}', 'java.lang.String;}}}}}}']
    const rawValue = JSON.stringify([entry])
    storage.setItem(storage.key(0)!, rawValue)

    for (const entries of [
      readTodayRecommendationHistory('viewer-1', entry.date, 'autumn', null),
      readAllRecentTodayRecommendationHistory('viewer-1', entry.date),
    ]) {
      assert.equal(entries[0].recommendation.summary, '상하의 색을 연결했어요.')
      assert.deepEqual(entries[0].recommendation.reasons, ['여유로운 핏을 연결해요.'])
      assert.deepEqual(entries[0].recommendation.items, entry.recommendation.items)
    }
    assert.equal(storage.getItem(storage.key(0)!), rawValue)
    assert.equal(cleanRecommendationText('그레이(멜란지)와 블랙을 연결해요.'), '그레이(멜란지)와 블랙을 연결해요.')
    assert.equal(cleanRecommendationText('재킷의 비율을 정리합니다. }}}}}'), '재킷의 비율을 정리합니다.')
    assert.equal(cleanRecommendationText('색을 연결해요. }'), '색을 연결해요.')
  })
})

test('이전 추천 문구를 자연스럽게 표시하면서 저장된 문구는 보존한다', () => {
  const recommendation = createEntry(0, 'winter', null).recommendation
  const oldReason = '무채색을 함께 사용해 새로운 색 계열이 늘어나는 것을 줄였어요.'
  recommendation.summary = `겨울에 입을 기본 구성을 골랐어요. ${oldReason}`
  recommendation.reasons = [oldReason]

  const displayed = normalizeRecommendationText(recommendation)
  assert.equal(displayed.summary, '겨울에 입기 좋은 코디예요. 무채색을 섞어 전체 색감을 차분하게 맞췄어요.')
  assert.deepEqual(displayed.reasons, ['무채색을 섞어 전체 색감을 차분하게 맞췄어요.'])
  assert.deepEqual(recommendation.reasons, [oldReason])
})

test('이전 기록의 질감과 외출 안내를 숨기고 실제 조합 포인트와 개인 체감 근거는 보존한다', () => {
  const recommendation = createEntry(0, 'winter', null).recommendation
  const useful = '블랙 코트에 베이지 모카신을 더해 전체가 무거워 보이지 않아요.'
  const personal = '비슷한 평균 기온에서 남긴 체감 기록을 참고해 보온성을 더 고려했어요.'
  recommendation.reasons = [
    '단색 옷과 함께 입으면 하의에 있는 능직의 사선 결이 더 또렷하게 보여요.',
    useful, personal,
    '체감온도가 7.3°C라 외출할 땐 미드 구스 다운 후디드 자켓까지 챙겨 입으세요.',
    '체감온도가 -1.2°C라 밖에서는 가디건 위에 스에웨 A2 레더자켓까지 겹쳐 입어 보세요.',
    '체감 7.3°C라 겉옷을 더해 보온을 챙겼어요.',
    '체감 7.3°C에 맞춰 니트 위에 겉옷을 겹쳐 입는 구성이에요.',
    '단색 옷과 함께 입으면 아우터에 있는 누빔의 입체감이 더 또렷하게 보여요.',
  ]
  assert.deepEqual(normalizeRecommendationText(recommendation).reasons, [useful, personal])
  assert.equal(recommendation.reasons.length, 8)
  assert.equal(recommendation.reasons[3], '체감온도가 7.3°C라 외출할 땐 미드 구스 다운 후디드 자켓까지 챙겨 입으세요.')
})

test('계절과 스타일별 기록을 합쳐 최신 10개만 반환한다', () => {
  withStorage((storage) => {
    const entries = Array.from({ length: 12 }, (_, index) =>
      createEntry(
        index,
        index % 2 === 0 ? 'autumn' : 'winter',
        index % 2 === 0 ? 'casual' : 'minimal',
      ),
    )

    storage.setItem(
      'closet:today-outfit-recommendation:v8:viewer-1:2026-08-26:autumn:casual',
      JSON.stringify(entries.filter((entry) => entry.season === 'autumn')),
    )
    storage.setItem(
      'closet:today-outfit-recommendation:v8:viewer-1:2026-08-26:winter:minimal',
      JSON.stringify(entries.filter((entry) => entry.season === 'winter')),
    )
    storage.setItem(
      'closet:today-outfit-recommendation:v8:other-viewer:2026-08-26:autumn:casual',
      JSON.stringify([createEntry(99, 'autumn', 'casual')]),
    )

    const recent = readRecentTodayRecommendationHistory(
      'viewer-1',
      '2026-08-26',
    )

    assert.equal(recent.length, 10)
    assert.deepEqual(
      recent.map((entry) => entry.id),
      Array.from({ length: 10 }, (_, index) => `history-${11 - index}`),
    )
  })
})

test('전체 기록은 같은 사용자와 날짜의 일반 추천과 기준별 추천을 합쳐 최신 10개만 반환한다', () => {
  withStorage((storage) => {
    const scopes = [undefined, 'base-a', 'base-b'] as const
    const entries = Array.from({ length: 15 }, (_, index) =>
      createEntry(
        index,
        index % 2 === 0 ? 'autumn' : 'winter',
        index % 2 === 0 ? 'casual' : 'minimal',
        scopes[index % scopes.length],
      ),
    )

    for (const baseItemId of scopes) {
      const suffix = baseItemId === undefined ? '' : `:base:${baseItemId}`
      for (const [season, style] of [['autumn', 'casual'], ['winter', 'minimal']] as const) {
        storage.setItem(
          `closet:today-outfit-recommendation:v8:viewer-1:2026-08-26:${season}:${style}${suffix}`,
          JSON.stringify(entries.filter((entry) =>
            entry.baseItemId === baseItemId && entry.season === season && entry.style === style,
          )),
        )
      }
    }

    storage.setItem(
      'closet:today-outfit-recommendation:v8:other-viewer:2026-08-26:autumn:casual',
      JSON.stringify([createEntry(99, 'autumn', 'casual')]),
    )
    const otherDate = createEntry(98, 'autumn', 'casual', 'base-a')
    otherDate.date = '2026-08-27'
    otherDate.recommendation.date = otherDate.date
    storage.setItem(
      'closet:today-outfit-recommendation:v8:viewer-1:2026-08-27:autumn:casual:base:base-a',
      JSON.stringify([otherDate]),
    )

    assert.deepEqual(
      readAllRecentTodayRecommendationHistory('viewer-1', '2026-08-26'),
      entries.slice(-10).reverse(),
    )
    for (const baseItemId of scopes) {
      assert.deepEqual(
        readRecentTodayRecommendationHistory('viewer-1', '2026-08-26', baseItemId),
        entries.filter((entry) => entry.baseItemId === baseItemId).reverse(),
      )
    }
  })
})

test('전체 기록은 잘못된 기준 메타데이터와 저장 범위를 건너뛴다', () => {
  withStorage((storage) => {
    const genericEntry = createEntry(1, 'autumn', 'casual')
    const misplacedEntry = createEntry(2, 'autumn', 'casual', 'base-a')
    const anchoredEntry = createEntry(3, 'autumn', 'casual', 'base:b/아이템')
    storage.setItem(
      'closet:today-outfit-recommendation:v8:viewer-1:2026-08-26:autumn:casual',
      JSON.stringify([genericEntry, misplacedEntry]),
    )
    storage.setItem(
      'closet:today-outfit-recommendation:v8:viewer-1:2026-08-26:autumn:casual:base:base%3Ab%2F%EC%95%84%EC%9D%B4%ED%85%9C',
      JSON.stringify([anchoredEntry]),
    )
    storage.setItem(
      'closet:today-outfit-recommendation:v8:viewer-1:2026-08-26:autumn:casual:base:base-a',
      JSON.stringify([
        { ...misplacedEntry, baseItemId: null },
        { ...misplacedEntry, baseItemId: 42 },
        { ...misplacedEntry, baseItemId: {} },
      ]),
    )
    storage.setItem(
      'closet:today-outfit-recommendation:v8:viewer-1:2026-08-26:winter:minimal:base:base-a',
      JSON.stringify([misplacedEntry]),
    )
    storage.setItem(
      'closet:today-outfit-recommendation:v8:viewer-1:2026-08-26:autumn:casual:base:invalid-unicode',
      JSON.stringify([createEntry(99, 'autumn', 'casual', String.fromCharCode(0xd800))]),
    )

    assert.deepEqual(
      readAllRecentTodayRecommendationHistory('viewer-1', '2026-08-26'),
      [anchoredEntry, genericEntry],
    )
    assert.deepEqual(
      readRecentTodayRecommendationHistory('viewer-1', '2026-08-26'),
      [genericEntry],
    )
    assert.deepEqual(
      readRecentTodayRecommendationHistory('viewer-1', '2026-08-26', anchoredEntry.baseItemId),
      [anchoredEntry],
    )
  })
})

test('같은 조합도 일반 추천과 기준 아이템별 기록을 따로 저장한다', () => {
  withStorage((storage) => {
    const entry = createEntry(1, 'autumn', 'casual')
    const anotherItem = createEntry(2, 'autumn', 'casual').recommendation.items[0]
    const recommendation = {
      ...entry.recommendation,
      items: [...entry.recommendation.items, anotherItem],
    }

    for (const baseItemId of [undefined, 'item-1', 'item-2']) {
      storeTodayRecommendation(
        'viewer-1',
        entry.date,
        entry.season,
        entry.style,
        0,
        recommendation,
        baseItemId,
      )
    }

    assert.equal(storage.length, 3)
    assert.ok(
      storage.getItem(
        `closet:today-outfit-recommendation:v8:viewer-1:2026-08-26:autumn:casual:color-rules:${OUTFIT_COLOR_RULES_VERSION}`,
      ),
    )

    for (const baseItemId of [undefined, 'item-1', 'item-2']) {
      const history = readTodayRecommendationHistory(
        'viewer-1',
        entry.date,
        entry.season,
        entry.style,
        baseItemId,
      )
      assert.equal(history.length, 1)
      assert.equal(history[0].baseItemId, baseItemId)
      assert.deepEqual(
        readRecentTodayRecommendationHistory('viewer-1', entry.date, baseItemId),
        history,
      )
    }

    assert.deepEqual(
      readRecentTodayRecommendationHistory('viewer-1', entry.date, 'item-3'),
      [],
    )
  })
})

test('추천 설명과 조합 이유를 기록에 저장하고 같은 조합의 최신 설명으로 갱신한다', () => {
  withStorage(() => {
    const entry = createEntry(1, 'autumn', 'casual')
    const firstHistory = storeTodayRecommendation(
      'viewer-1',
      entry.date,
      entry.season,
      entry.style,
      0,
      entry.recommendation,
    )
    const updatedRecommendation = {
      ...entry.recommendation,
      summary: '업데이트된 추천 설명',
      reasons: ['업데이트된 조합 이유', '두 번째 조합 이유'],
    }

    storeTodayRecommendation(
      'viewer-1',
      entry.date,
      entry.season,
      entry.style,
      1,
      updatedRecommendation,
    )

    const [stored] = readTodayRecommendationHistory(
      'viewer-1',
      entry.date,
      entry.season,
      entry.style,
    )
    assert.equal(stored.id, firstHistory[0].id)
    assert.equal(stored.createdAt, firstHistory[0].createdAt)
    assert.equal(stored.variation, 1)
    assert.equal(stored.recommendation.summary, updatedRecommendation.summary)
    assert.deepEqual(
      stored.recommendation.reasons,
      updatedRecommendation.reasons,
    )
  })
})

test('이전 일반 추천은 기록에 보존하고 현재 버전의 초기 캐시로 재사용하지 않는다', () => {
  withStorage((storage) => {
    const legacyEntry = createEntry(1, 'autumn', 'casual')
    const legacyKey =
      'closet:today-outfit-recommendation:v8:viewer-1:2026-08-26:autumn:casual'
    const legacyValue = JSON.stringify([{
      ...legacyEntry,
      recommendation: { ...legacyEntry.recommendation, colorSchemeApplied: undefined },
    }])
    storage.setItem(legacyKey, legacyValue)

    storeTodayRecommendation(
      'viewer-1',
      legacyEntry.date,
      legacyEntry.season,
      legacyEntry.style,
      0,
      legacyEntry.recommendation,
      'item-1',
    )

    assert.equal(storage.getItem(legacyKey), legacyValue)
    assert.deepEqual(
      readTodayRecommendationHistory(
        'viewer-1',
        legacyEntry.date,
        legacyEntry.season,
        legacyEntry.style,
      ),
      [],
    )
    assert.deepEqual(
      readRecentTodayRecommendationHistory('viewer-1', legacyEntry.date),
      [legacyEntry],
    )
  })
})

test('직전 색 판정 버전의 기록을 보존하면서 새 버전의 초기 캐시를 따로 저장한다', () => {
  withStorage((storage) => {
    const previous = { ...createEntry(1, 'autumn', null), colorRulesVersion: 'oklch-v6' }
    const key = `closet:today-outfit-recommendation:v8:viewer-1:${previous.date}:autumn:wardrobe:color-rules:oklch-v6`
    const raw = JSON.stringify([previous])
    storage.setItem(key, raw)

    assert.deepEqual(readTodayRecommendationHistory('viewer-1', previous.date, 'autumn', null), [])
    assert.deepEqual(readAllRecentTodayRecommendationHistory('viewer-1', previous.date), [previous])
    storeTodayRecommendation('viewer-1', previous.date, 'autumn', null, 0, previous.recommendation)
    const current = readTodayRecommendationHistory('viewer-1', previous.date, 'autumn', null)
    assert.equal(current.length, 1)
    assert.equal(current[0].colorRulesVersion, OUTFIT_COLOR_RULES_VERSION)
    assert.equal(readAllRecentTodayRecommendationHistory('viewer-1', previous.date).length, 2)
    assert.equal(storage.getItem(key), raw)
  })
})

test('기준 아이템이 빠진 결과나 준비되지 않은 결과는 기록하지 않는다', () => {
  withStorage((storage) => {
    const entry = createEntry(1, 'autumn', 'casual')
    const history = storeTodayRecommendation(
      'viewer-1',
      entry.date,
      entry.season,
      entry.style,
      0,
      entry.recommendation,
      'item-1',
    )
    const originalValue = storage.getItem(storage.key(0)!)
    const invalidRecommendations = [
      createEntry(2, 'autumn', 'casual').recommendation,
      { ...entry.recommendation, ready: false },
      { ...entry.recommendation, items: [] },
      { ...entry.recommendation, items: [null as unknown as WardrobeItem] },
    ]

    for (const recommendation of invalidRecommendations) {
      assert.deepEqual(
        storeTodayRecommendation(
          'viewer-1',
          entry.date,
          entry.season,
          entry.style,
          1,
          recommendation,
          'item-1',
        ),
        history,
      )
      assert.equal(storage.getItem(storage.key(0)!), originalValue)
    }
  })
})

test('기준 정보나 실제 아이템이 일치하지 않는 캐시 기록은 제외한다', () => {
  withStorage((storage) => {
    const entry = createEntry(1, 'autumn', 'casual')
    storeTodayRecommendation(
      'viewer-1',
      entry.date,
      entry.season,
      entry.style,
      0,
      entry.recommendation,
      'item-1',
    )
    const scopedKey = storage.key(0)!
    const matchingEntry = { ...entry, baseItemId: 'item-1', colorRulesVersion: OUTFIT_COLOR_RULES_VERSION }
    const corruptEntries = [
      entry,
      {
        ...matchingEntry,
        baseItemId: 'item-2',
        recommendation: createEntry(2, 'autumn', 'casual').recommendation,
      },
      {
        ...matchingEntry,
        recommendation: createEntry(2, 'autumn', 'casual').recommendation,
      },
      {
        ...matchingEntry,
        recommendation: { ...entry.recommendation, items: [null] },
      },
      {
        ...matchingEntry,
        recommendation: { ...entry.recommendation, ready: false },
      },
      {
        ...matchingEntry,
        recommendation: { ...entry.recommendation, summary: null },
      },
      {
        ...matchingEntry,
        recommendation: { ...entry.recommendation, reasons: '잘못된 이유' },
      },
      {
        ...matchingEntry,
        recommendation: { ...entry.recommendation, reasons: [null] },
      },
      {
        ...matchingEntry,
        recommendation: { ...entry.recommendation, style: 'minimal' },
      },
    ]
    storage.setItem(scopedKey, JSON.stringify([...corruptEntries, matchingEntry]))

    assert.deepEqual(
      readTodayRecommendationHistory(
        'viewer-1',
        entry.date,
        entry.season,
        entry.style,
        'item-1',
      ),
      [matchingEntry],
    )
    assert.deepEqual(
      readRecentTodayRecommendationHistory('viewer-1', entry.date, 'item-1'),
      [matchingEntry],
    )
    assert.deepEqual(
      readAllRecentTodayRecommendationHistory('viewer-1', entry.date),
      [matchingEntry],
    )
    assert.deepEqual(
      readRecentTodayRecommendationHistory('viewer-1', entry.date),
      [],
    )
    assert.deepEqual(
      readRecentTodayRecommendationHistory('viewer-1', entry.date, 'item-2'),
      [],
    )
  })
})

test('손상된 다른 범위의 캐시가 있어도 유효한 추천 기록은 읽는다', () => {
  withStorage((storage) => {
    const entry = createEntry(1, 'autumn', 'casual')
    storage.setItem(
      'closet:today-outfit-recommendation:v8:viewer-1:2026-08-26:winter:minimal',
      '{invalid json',
    )
    storage.setItem(
      'closet:today-outfit-recommendation:v8:viewer-1:2026-08-26:autumn:casual',
      JSON.stringify([entry]),
    )

    assert.deepEqual(
      readRecentTodayRecommendationHistory('viewer-1', entry.date),
      [entry],
    )
    assert.deepEqual(
      readAllRecentTodayRecommendationHistory('viewer-1', entry.date),
      [entry],
    )
    assert.deepEqual(
      readTodayRecommendationHistory('viewer-1', entry.date, 'winter', 'minimal'),
      [],
    )
  })
})

test('캐시 후보의 기준 아이템 포함 여부를 실제 아이템 ID로 확인한다', () => {
  const recommendation = createEntry(1, 'autumn', 'casual').recommendation

  assert.equal(matchesTodayRecommendationBaseItem(recommendation), true)
  assert.equal(matchesTodayRecommendationBaseItem(recommendation, 'item-1'), true)
  assert.equal(matchesTodayRecommendationBaseItem(recommendation, 'item-2'), false)
  assert.equal(
    matchesTodayRecommendationBaseItem({ ...recommendation, items: [] }, 'item-1'),
    false,
  )
})

test('추천 쿼리 캐시는 일반 추천과 각 기준 아이템을 구분한다', () => {
  const client = new QueryClient()
  const recommendation = createEntry(1, 'autumn', 'casual').recommendation
  const createKey = (baseItemId?: string) =>
    queryKeys.planner.todayRecommendation(
      'viewer-1',
      '2026-08-26',
      'autumn',
      'auto',
      0,
      [],
      baseItemId,
    )

  try {
    client.setQueryData(createKey(), recommendation)
    client.setQueryData(createKey('item-1'), {
      ...recommendation,
      headline: '첫 번째 아이템 중심 코디',
    })

    assert.deepEqual(client.getQueryData(createKey()), recommendation)
    assert.equal(
      client.getQueryData<typeof recommendation>(createKey('item-1'))?.headline,
      '첫 번째 아이템 중심 코디',
    )
    assert.equal(client.getQueryData(createKey('item-2')), undefined)
  } finally {
    client.clear()
  }
})

test('색감별 추천은 캐시와 기록을 분리하고 기존 자동 기록은 유지한다', () => {
  const client = new QueryClient()
  const entry = createEntry(1, 'autumn', null)
  const autoKey = queryKeys.planner.todayRecommendation(
    'viewer-1', entry.date, entry.season, 'auto', 0, [],
  )
  const accentKey = queryKeys.planner.todayRecommendation(
    'viewer-1', entry.date, entry.season, 'accent', 0, [],
  )

  try {
    client.setQueryData(autoKey, entry.recommendation)
    assert.equal(client.getQueryData(accentKey), undefined)
  } finally {
    client.clear()
  }

  withStorage((storage) => {
    storeTodayRecommendation(
      'viewer-1', entry.date, entry.season, null, 0, entry.recommendation,
    )
    storeTodayRecommendation(
      'viewer-1', entry.date, entry.season, null, 0,
      { ...entry.recommendation, colorSchemeApplied: false },
      undefined,
      'accent',
    )

    assert.equal(storage.length, 2)
    assert.equal(readTodayRecommendationHistory('viewer-1', entry.date, entry.season, null)[0].colorScheme, undefined)
    assert.equal(readTodayRecommendationHistory('viewer-1', entry.date, entry.season, null, undefined, 'accent')[0].colorScheme, 'accent')
    assert.equal(readTodayRecommendationHistory('viewer-1', entry.date, entry.season, null, undefined, 'accent')[0].recommendation.colorSchemeApplied, false)
    assert.equal(readAllRecentTodayRecommendationHistory('viewer-1', entry.date).length, 2)
  })
})


test('스타일 없는 새 추천은 별도로 저장하고 이전 스타일 기록도 계속 읽는다', () => {
  withStorage(() => {
    const legacy = createEntry(1, 'autumn', 'vintage')
    const current = createEntry(2, 'autumn', null)
    for (const entry of [legacy, current]) {
      storeTodayRecommendation('viewer-1', entry.date, entry.season, entry.style, entry.variation, entry.recommendation)
    }
    const initial = readTodayRecommendationHistory('viewer-1', current.date, 'autumn', null)
    assert.equal(initial.length, 1)
    assert.equal(initial[0].style, null)
    const all = readAllRecentTodayRecommendationHistory('viewer-1', current.date)
    assert.equal(all.length, 2)
    assert.ok(all.some((entry) => entry.style === 'vintage'))
    assert.ok(all.some((entry) => entry.style === null))
  })
})

test('같은 옷 조합의 체감 근거가 바뀌어도 이전 결과는 기록으로 보존하고 최신 버전만 초기 캐시로 고른다', () => {
  withStorage(() => {
    const entry = createEntry(1, 'autumn', null)
    const withContext = (revision: string) => ({
      ...entry.recommendation,
      thermalContext: { revision, direction: 'warmer' as const, strength: 0.5, sampleCount: 2 },
    })
    storeTodayRecommendation('viewer', entry.date, entry.season, null, 0, entry.recommendation)
    storeTodayRecommendation('viewer', entry.date, entry.season, null, 0, withContext('v1'))
    storeTodayRecommendation('viewer', entry.date, entry.season, null, 0, withContext('v2'))

    const history = readAllRecentTodayRecommendationHistory('viewer', entry.date)
    assert.equal(history.length, 3)
    assert.ok(history.some((value) => value.recommendation.thermalContext === undefined))
    assert.ok(history.some((value) => value.recommendation.thermalContext?.revision === 'v1'))
    assert.equal(new Set(history.map((value) => value.id)).size, 3)
    const current = readTodayRecommendationHistory('viewer', entry.date, entry.season, null, undefined, 'auto', 'v2')
    assert.equal(current.length, 1)
    assert.equal(current[0].recommendation.thermalContext?.revision, 'v2')
    assert.deepEqual(readTodayRecommendationHistory('viewer', entry.date, entry.season, null, undefined, 'auto', 'unknown'), [])
  })
})

test('저장한 코디의 허리선 추정 문구를 배색과 비교한 상품명으로 정리한다', () => {
  const recommendation = createEntry(0, 'winter', null).recommendation
  recommendation.summary = '위아래 밝기 차이가 커서 허리선이 또렷해 보여요.'
  recommendation.reasons = ['랩 플리츠 스커트 차콜 쪽이 더 짙어서 울리 칼라 니트 아이보리 색이 한층 밝아 보여요.']
  const displayed = normalizeRecommendationText(recommendation)
  assert.equal(displayed.summary, '상의와 하의의 밝기 대비')
  assert.deepEqual(displayed.reasons, ['울리 칼라 니트 아이보리 × 랩 플리츠 스커트 차콜'])
})

test('추천 기록에서 사라진 옷의 근거와 빈 항목은 숨기고 이전 기록에만 기존 요약을 표시한다', () => {
  const { recommendation } = createEntry(1, 'winter', null)
  assert.equal(recommendationPreview(recommendation), recommendation.summary)
  const season = { label: '계절', value: '겨울', itemIds: [] }
  recommendation.selectionCriteria = [
    season,
    { label: '배색', value: '명도 대비', itemIds: [recommendation.items[0].id, 'removed'] },
    { label: '보온', value: ' ', itemIds: [] },
  ]
  assert.deepEqual(getRecommendationCriteria(recommendation), [season])
  assert.equal(recommendationPreview(recommendation), null)
})

test('모델이 직접 고른 코디에만 스타일링 포인트를 표시하고 설명 없는 대안은 비워 둔다', () => {
  const { recommendation } = createEntry(1, 'winter', null)
  recommendation.selectionCriteria = [{ label: '배색', value: '상하의 명도 대비', itemIds: [] }]
  const stylingPoint = '니트와 데님을 함께 골랐습니다. 코트를 더해 단정하게 마무리했습니다.'
  assert.equal(recommendationPreview({ ...recommendation, source: 'ai', stylingPoint }), stylingPoint)
  assert.equal(recommendationPreview({ ...recommendation, source: 'fallback', stylingPoint }), null)
  assert.equal(recommendationPreview({ ...recommendation, source: 'ai', stylingPoint: null }), null)
  assert.equal(recommendationPreview(recommendation), '배색 · 상하의 명도 대비')
})
