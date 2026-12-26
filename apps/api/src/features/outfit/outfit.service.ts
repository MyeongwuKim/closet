import type { ClothingCategory, OutfitSource, Season } from '@prisma/client'
import { hasMinimumOutfitItems } from '@closet/types/outfit-items'
import { ServiceError } from '../../graphql/errors.js'
import { assertTextCharacters } from '../../lib/inputText.js'
import { imageService } from '../image/image.service.js'
import { wardrobeRepository } from '../wardrobe/wardrobe.repository.js'
import { hasCompleteOutfitBase } from './outfit-composition.js'
import { outfitRepository, type DetachedOutfitImage, type OutfitFilter } from './outfit.repository.js'
import { resolveOutfitPreviewImage, type OutfitPreviewImageInput } from './outfit-preview-storage.js'

export interface CreateOutfitInput {
  name: string
  style: string
  seasons: Season[]
  source?: OutfitSource
  note?: string | null
  items: Array<{
    wardrobeItemId: string
    layerOrder: number
    slot?: ClothingCategory | null
    isBaseLayer?: boolean | null
  }>
  previewImage?: OutfitPreviewImageInput | null
  previewImageAssetId?: string | null
}

export type UpdateOutfitInput = Pick<
  CreateOutfitInput,
  'name' | 'style' | 'seasons' | 'items' | 'previewImage'
>

export interface PlannerOnlyOutfitInput {
  itemIds: string[]
  items?: CreateOutfitInput['items'] | null
  seasons?: Season[] | null
  previewImage?: CreateOutfitInput['previewImage']
  name?: string | null
  style?: string | null
  source?: OutfitSource
}

interface SavedDuplicateMetadata {
  style: string
  source: OutfitSource
}

/** 날짜 코디는 기존 추천 제목과 이전 기록을 받을 수 있어 50자까지 유지한다. */
function normalizeOutfitText(rawName: string, rawStyle: string, plannerOnly = false) {
  assertTextCharacters(rawName, 'INVALID_OUTFIT')
  assertTextCharacters(rawStyle, 'INVALID_OUTFIT_STYLE')
  const name = rawName.trim() || (plannerOnly ? '직접 고른 코디' : '')
  const style = rawStyle.trim().replace(/\s+/g, ' ') || (plannerOnly ? '직접 구성' : '')
  const maxLength = plannerOnly ? 50 : 40
  if (!name) throw new ServiceError('코디 이름을 입력해주세요.', 'INVALID_OUTFIT')
  if (name.length > maxLength) {
    throw new ServiceError(`코디 이름은 ${maxLength}자 이내로 입력해주세요.`, 'INVALID_OUTFIT')
  }
  if (!style || style.length > 20) {
    throw new ServiceError('코디 스타일은 20자 이내로 입력해주세요.', 'INVALID_OUTFIT_STYLE')
  }
  return { name, style }
}

function normalizeSeasons(seasons: Season[], allowEmpty = false) {
  const uniqueSeasons = [...new Set(seasons)]
  if (!allowEmpty && uniqueSeasons.length === 0) {
    throw new ServiceError(
      '코디를 입을 계절을 하나 이상 선택해주세요.',
      'INVALID_OUTFIT_SEASONS',
    )
  }
  return uniqueSeasons
}

function getCommonSeasons(items: Array<{ seasons: Season[] }>) {
  if (items.length === 0 || items.some((item) => item.seasons.length === 0)) {
    return []
  }
  return items[0].seasons.filter((season) =>
    items.every((item) => item.seasons.includes(season)),
  )
}

/** 코디북과 날짜 코디 저장에 같은 소유권·활성 옷·구성 조건을 적용한다. 원피스는 단독 구성도 허용한다. */
async function requireOutfitWardrobeItems(userId: string, itemIds: string[]) {
  if (itemIds.length === 0 || new Set(itemIds).size !== itemIds.length) {
    throw new ServiceError('코디에 넣을 옷을 중복 없이 선택해주세요.', 'INVALID_OUTFIT_ITEMS')
  }

  const wardrobeItems = await wardrobeRepository.findManyOwnedByIds(userId, itemIds)
  if (wardrobeItems.length !== itemIds.length || wardrobeItems.some((item) => !item.category)) {
    throw new ServiceError('분류가 완료된 내 옷장 아이템만 코디에 넣을 수 있어요.', 'INVALID_OUTFIT_ITEMS')
  }
  if (!hasMinimumOutfitItems(wardrobeItems)) {
    throw new ServiceError('원피스 한 벌 또는 서로 다른 옷을 두 개 이상 선택해주세요.', 'INVALID_OUTFIT_ITEMS')
  }
  if (!hasCompleteOutfitBase(wardrobeItems.map((item) => item.category!))) {
    throw new ServiceError('상의나 아우터와 하의를 함께 선택해주세요. 원피스는 한 벌만 골라도 돼요.', 'INCOMPLETE_OUTFIT_ITEMS')
  }
  return wardrobeItems
}

/** 아우터와 중간 아우터는 옷의 등록 분류 안에서 코디별 위치를 정한다. */
function resolveSavedOutfitItems(
  inputItems: CreateOutfitInput['items'],
  wardrobeItems: Awaited<ReturnType<typeof requireOutfitWardrobeItems>>,
  previousItems: Array<{ wardrobeItemId: string; slot: ClothingCategory }> = [],
) {
  const itemById = new Map(wardrobeItems.map((item) => [item.id, item]))
  const previousSlots = new Map(previousItems.map((item) => [item.wardrobeItemId, item.slot]))

  return inputItems.map((item, index) => {
    const wardrobeItem = itemById.get(item.wardrobeItemId)!
    const slot = item.slot ?? wardrobeItem.category!
    if (slot !== wardrobeItem.category &&
      (!(slot === 'outer' || slot === 'midlayer') ||
        (!wardrobeItem.additionalCategories.includes(slot) && previousSlots.get(item.wardrobeItemId) !== slot))) {
      throw new ServiceError('옷에 등록된 카테고리의 위치를 선택해주세요.', 'INVALID_OUTFIT_SLOT')
    }
    if (item.isBaseLayer && (slot !== 'top' || wardrobeItem.category !== 'top')) {
      throw new ServiceError('받쳐 입는 옷은 옷장의 상의에서 골라주세요.', 'INVALID_OUTFIT_SLOT')
    }
    return {
      wardrobeItemId: item.wardrobeItemId,
      slot,
      ...(item.isBaseLayer ? { isBaseLayer: true } : {}),
      layerOrder: Number.isInteger(item.layerOrder) ? item.layerOrder : index,
    }
  })
}

async function requireOutfit(userId: string, outfitId: string) {
  const outfit = await outfitRepository.findById(userId, outfitId)
  if (!outfit) {
    throw new ServiceError('코디를 찾을 수 없어요.', 'OUTFIT_NOT_FOUND')
  }
  return outfit
}

async function findSavedDuplicate(
  userId: string,
  itemIds: string[],
  excludeOutfitId?: string,
  metadata?: SavedDuplicateMetadata,
) {
  const uniqueItemIds = [...new Set(itemIds)]
  const candidates = await outfitRepository.findSavedCandidatesByItems(
    userId,
    uniqueItemIds,
    excludeOutfitId,
  )
  return candidates.find(
    (candidate) =>
      candidate.items.length === uniqueItemIds.length &&
      candidate.items.every((item) =>
        uniqueItemIds.includes(item.wardrobeItemId),
      ) &&
      (!metadata ||
        (candidate.style === metadata.style &&
          candidate.source === metadata.source)),
  )
}

async function addOutfitPreview(
  userId: string,
  outfitId: string,
  previewImage: NonNullable<CreateOutfitInput['previewImage']>,
) {
  const outfit = await requireOutfit(userId, outfitId)
  const model = previewImage.model.trim()
  if (!model) {
    throw new ServiceError(
      'AI 룩북 생성 모델 정보가 없어요.',
      'INVALID_GENERATED_IMAGE',
    )
  }

  const imageAsset = await resolveOutfitPreviewImage(userId, previewImage, outfit.items.map((item) => item.wardrobeItemId), outfit.style)
  const result = await outfitRepository.addGeneration(outfitId, { userId, imageAssetId: imageAsset.id, model: imageAsset.model })
  await releaseDetachedImages(userId, result.detachedAssets)
  return result.outfit
}

/** DB 커밋 뒤 끊어진 이전 이미지만 정리한다. 삭제 재시도는 이미지 저장소에 맡기고 저장 성공을 오류로 바꾸지 않는다. */
async function releaseDetachedImages(userId: string, assets: DetachedOutfitImage[]) {
  const uniqueAssets = [...new Map(assets.map((asset) => [asset.id, asset])).values()]
  const results = await Promise.allSettled(uniqueAssets.map((asset) => imageService.removeGeneratedImage(userId, asset)))
  if (results.some((result) => result.status === 'rejected')) console.warn('[outfit] detached preview cleanup will retry')
}

export const outfitService = {
  list(userId: string, filter: OutfitFilter) {
    return outfitRepository.findMany(userId, {
      ...filter,
      wardrobeItemIds: [...new Set(filter.wardrobeItemIds ?? [])],
    })
  },

  get(userId: string, outfitId: string) {
    return requireOutfit(userId, outfitId)
  },

  findSavedDuplicate(
    userId: string,
    itemIds: string[],
    excludeOutfitId?: string,
    metadata?: SavedDuplicateMetadata,
  ) {
    return findSavedDuplicate(userId, itemIds, excludeOutfitId, metadata)
  },

  async addPreview(
    userId: string,
    outfitId: string,
    previewImage: NonNullable<CreateOutfitInput['previewImage']>,
  ) {
    return addOutfitPreview(userId, outfitId, previewImage)
  },

  async create(userId: string, input: CreateOutfitInput) {
    const { name, style } = normalizeOutfitText(input.name, input.style)
    assertTextCharacters(input.note, 'INVALID_OUTFIT', true)
    const note = input.note?.trim() || null
    if (note && note.length > 1000) throw new ServiceError('코디 메모는 1000자 이내로 입력해주세요.', 'INVALID_OUTFIT')
    const seasons = normalizeSeasons(input.seasons)
    const itemIds = input.items.map(({ wardrobeItemId }) => wardrobeItemId)

    const wardrobeItems = await requireOutfitWardrobeItems(userId, itemIds)
    const duplicate = await findSavedDuplicate(userId, itemIds)
    if (duplicate) {
      throw new ServiceError(
        `같은 옷 조합이 이미 '${duplicate.name}' 코디로 저장되어 있어요.`,
        'DUPLICATE_OUTFIT',
      )
    }

    const outfitItems = resolveSavedOutfitItems(input.items, wardrobeItems)
    if (input.previewImage && input.previewImageAssetId) {
      throw new ServiceError(
        'AI 룩북은 한 가지 방식으로만 저장할 수 있어요.',
        'INVALID_GENERATED_IMAGE',
      )
    }

    const model = input.previewImage?.model.trim()
    if (input.previewImage && !model) {
      throw new ServiceError(
        'AI 룩북 생성 모델 정보가 없어요.',
        'INVALID_GENERATED_IMAGE',
      )
    }

    const storedPreview = input.previewImageAssetId
      ? await imageService.getGeneratedImage(userId, input.previewImageAssetId)
      : null
    if (storedPreview) {
      const previewItemIds = storedPreview.metadata?.selectedItemIds
      const normalizedPreviewItemIds = Array.isArray(previewItemIds)
        ? previewItemIds.filter(
            (itemId): itemId is string => typeof itemId === 'string',
          )
        : []
      if (
        normalizedPreviewItemIds.length !== itemIds.length ||
        normalizedPreviewItemIds.some(
          (itemId) => !itemIds.includes(itemId),
        )
      ) {
        throw new ServiceError(
          '선택한 옷과 AI 룩북의 옷 구성이 일치하지 않아요.',
          'INVALID_GENERATED_IMAGE',
        )
      }
    }

    const uploadedImageAsset = input.previewImage
      ? await resolveOutfitPreviewImage(userId, input.previewImage, itemIds, style)
      : null
    const imageAssetId = storedPreview?.assetId ?? uploadedImageAsset?.id
    const generationModel = storedPreview?.model ?? uploadedImageAsset?.model

    // 저장 실패의 새 결과도 재사용할 수 있게 남기고, 미참조 24시간 정리 정책으로 처리한다.
    const savedOutfit = await outfitRepository.create({
      userId,
      name,
      style,
      seasons,
      source: imageAssetId ? 'ai' : (input.source ?? 'manual'),
      note,
      items: outfitItems,
      generation: imageAssetId && generationModel
        ? {
            userId,
            imageAssetId,
            model: generationModel,
          }
        : undefined,
    })
    return savedOutfit
  },

  /** 날짜 저장을 위한 입력을 검증한다. 실제 코디 생성과 날짜 연결은 플래너 트랜잭션에서 함께 처리한다. */
  async preparePlannerOutfit(userId: string, input: PlannerOnlyOutfitInput) {
    const { name, style } = normalizeOutfitText(input.name ?? '', input.style ?? '', true)
    const wardrobeItems = await requireOutfitWardrobeItems(userId, input.itemIds)
    const positions = input.items ?? input.itemIds.map((wardrobeItemId, layerOrder) => ({ wardrobeItemId, layerOrder }))
    if (positions.length !== input.itemIds.length || positions.some((item, index) => item.wardrobeItemId !== input.itemIds[index])) {
      throw new ServiceError('코디의 옷과 배치 정보를 확인해주세요.', 'INVALID_OUTFIT_ITEMS')
    }
    const outfitItems = resolveSavedOutfitItems(positions, wardrobeItems)

    const model = input.previewImage?.model.trim()
    if (input.previewImage && !model) {
      throw new ServiceError(
        'AI 룩북 생성 모델 정보가 없어요.',
        'INVALID_GENERATED_IMAGE',
      )
    }
    const imageAsset = input.previewImage
      ? await resolveOutfitPreviewImage(userId, input.previewImage, input.itemIds, style)
      : null

    return {
      userId,
      name,
      style,
      seasons: input.seasons ? normalizeSeasons(input.seasons) : getCommonSeasons(wardrobeItems),
      source: input.source ?? (imageAsset ? 'ai' : 'manual'),
      plannerOnly: true,
      items: outfitItems,
      generation: imageAsset
        ? {
            userId,
            imageAssetId: imageAsset.id,
            model: imageAsset.model,
          }
        : undefined,
    } satisfies Parameters<typeof outfitRepository.create>[0]
  },

  /** 날짜에 연결하기 전의 독립 플래너 코디가 필요한 호환 호출에서만 사용한다. */
  async createPlannerOnly(userId: string, input: PlannerOnlyOutfitInput) {
    return outfitRepository.create(await outfitService.preparePlannerOutfit(userId, input))
  },

  /** 날짜 코디를 코디북에 별도 복사한다. 같은 조합이 있으면 날짜·기존 코디를 바꾸지 않고 반환한다. */
  async copyPlannerOutfitToLookbook(
    userId: string,
    outfitId: string,
    previewImage?: CreateOutfitInput['previewImage'],
  ) {
    const outfit = await requireOutfit(userId, outfitId)
    if (!outfit.plannerOnly) return outfit
    const duplicate = await findSavedDuplicate(
      userId,
      outfit.items.map((item) => item.wardrobeItemId),
      outfit.id,
    )
    // 이미 있는 코디북을 날짜의 옷·사진으로 덮거나 플래너 연결을 합치지 않는다.
    if (duplicate) return duplicate
    const model = previewImage?.model.trim()
    if (previewImage && !model) {
      throw new ServiceError(
        'AI 룩북 생성 모델 정보가 없어요.',
        'INVALID_GENERATED_IMAGE',
      )
    }
    const imageAsset = previewImage
      ? await resolveOutfitPreviewImage(userId, previewImage, outfit.items.map((item) => item.wardrobeItemId), outfit.style)
      : null

    const generation = imageAsset ? { userId, imageAssetId: imageAsset.id, model: imageAsset.model } : undefined
    const result = await outfitRepository.copyPlannerOutfitToLookbook(outfitId, generation)
    return result.outfit
  },

  async update(userId: string, outfitId: string, input: UpdateOutfitInput) {
    const currentOutfit = await requireOutfit(userId, outfitId)
    const { name, style } = normalizeOutfitText(input.name, input.style)
    const seasons = normalizeSeasons(
      input.seasons,
      currentOutfit.seasons.length === 0,
    )
    const itemIds = input.items.map(({ wardrobeItemId }) => wardrobeItemId)

    const wardrobeItems = await requireOutfitWardrobeItems(userId, itemIds)
    const duplicate = await findSavedDuplicate(
      userId,
      itemIds,
      outfitId,
    )
    if (duplicate) {
      throw new ServiceError(
        `같은 옷 조합이 이미 '${duplicate.name}' 코디로 저장되어 있어요.`,
        'DUPLICATE_OUTFIT',
      )
    }

    const outfitItems = resolveSavedOutfitItems(input.items, wardrobeItems, currentOutfit.items)
    const itemsChanged =
      currentOutfit.items.length !== outfitItems.length ||
      currentOutfit.items.some((item, index) =>
        item.wardrobeItemId !== outfitItems[index].wardrobeItemId ||
        item.slot !== outfitItems[index].slot ||
        Boolean(item.isBaseLayer) !== Boolean(outfitItems[index].isBaseLayer),
      )
    const model = input.previewImage?.model.trim()
    if (input.previewImage && !model) {
      throw new ServiceError(
        'AI 룩북 생성 모델 정보가 없어요.',
        'INVALID_GENERATED_IMAGE',
      )
    }

    const imageAsset = input.previewImage
      ? await resolveOutfitPreviewImage(userId, input.previewImage, itemIds, style)
      : null
    const resetGenerations = itemsChanged && !imageAsset
    const result = await outfitRepository.update(outfitId, {
      name,
      style,
      seasons,
      resetGenerations,
      items: outfitItems,
      generation: imageAsset
        ? {
            userId,
            imageAssetId: imageAsset.id,
            model: imageAsset.model,
          }
        : undefined,
    })
    await releaseDetachedImages(userId, result.detachedAssets)
    return result.outfit
  },

  async remove(userId: string, outfitId: string) {
    await requireOutfit(userId, outfitId)
    const result = await outfitRepository.remove(outfitId)
    await releaseDetachedImages(userId, result.detachedAssets)
    return result.outfit
  },
}
