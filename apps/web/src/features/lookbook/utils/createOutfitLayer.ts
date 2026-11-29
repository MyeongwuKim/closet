import type { WardrobeItem } from '@closet/types'
import type { OutfitLayer, OutfitWardrobeItem } from '../types'
import { getOutfitLayerSlot } from './outfitSelection'

export function createOutfitLayer(
  item: WardrobeItem,
  currentLayers: OutfitLayer[],
): OutfitLayer {
  return {
    wardrobeItemId: item.id,
    order: (currentLayers.at(-1)?.order ?? -1) + 1,
  }
}

/** 편집 보드에서 정한 이너 순서와 아우터 위치를 날짜 코디와 코디북의 저장 입력에 옮긴다. */
export function createOutfitItemInputs(items: readonly OutfitWardrobeItem[]) {
  return items.map((item, layerOrder) => ({
    wardrobeItemId: item.id,
    layerOrder,
    slot: getOutfitLayerSlot(item, item.category),
    isBaseLayer: item.isBaseLayer || undefined,
  }))
}

/** 옷이 아직 해당 분류에 속하는지 확인한 뒤 저장했던 초안의 위치를 복원한다. */
export function createOutfitLayers(items: WardrobeItem[], params: URLSearchParams) {
  const baseLayerIds = params.get('baseLayers')?.split(',') ?? []
  const outerIds = params.get('outerItems')?.split(',') ?? []
  const midlayerIds = params.get('midlayerItems')?.split(',') ?? []
  return items.map<OutfitLayer>((item, order) => {
    const isBaseLayer = item.category === 'top' && baseLayerIds.includes(item.id)
    const requestedSlot = outerIds.includes(item.id) ? 'outer' : midlayerIds.includes(item.id) ? 'midlayer' : null
    const slot = isBaseLayer ? undefined : getOutfitLayerSlot(item, requestedSlot)
    return { wardrobeItemId: item.id, order, slot, isBaseLayer: isBaseLayer || undefined }
  })
}
