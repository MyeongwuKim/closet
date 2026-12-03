import { useState } from 'react'
import type { WardrobeItem } from '@closet/types'
import { ComposerLookCanvas } from './ComposerLookCanvas'
import { outfitSlots, type OutfitSlot } from './outfitSlots'
import type { OutfitWardrobeItem } from '../types'
import { OutfitBaseLayerControl } from './OutfitBaseLayerControl'
import { OutfitCompactWardrobe } from './OutfitCompactWardrobe'
import { OutfitWardrobePicker } from './OutfitWardrobePicker'
import { applyOutfitLayerSlot, getOutfitLayerSlot, getOutfitSelectionCapacity, getOutfitSlotId, type OutfitSelectionCategory } from '../utils/outfitSelection'
import './OutfitStylingLayout.css'

interface OutfitSlotEditorProps {
  items: WardrobeItem[]
  selectedItems: OutfitWardrobeItem[]
  onChange: (items: OutfitWardrobeItem[]) => void
  className?: string
  lookName?: string
  studio?: boolean
}

/** 추천·코디북·플래너·착용 기록에서 같은 코디 보드로 옷과 이너 순서를 편집하고 변경한 구성을 부모에 전달한다. */
export function OutfitSlotEditor({
  items,
  selectedItems,
  onChange,
  className = '',
  lookName,
  studio = false,
}: OutfitSlotEditorProps) {
  const [pickerSlot, setPickerSlot] = useState<OutfitSlot | null>(null)
  const mainItems = selectedItems.filter((item) => !item.isBaseLayer)

  /** 현재 선택 칸만 교체한다. 원피스와 하의의 충돌은 정리하며 다른 칸의 소품은 유지한다. */
  const applySlotItems = (slot: OutfitSlot, selectedItemIds: string[]) => {

    const nextSlotItems = selectedItemIds.flatMap((itemId) => {
      const item = items.find((candidate) => candidate.id === itemId)
      if (!item) return []
      const layerSlot = getOutfitLayerSlot(item, slot.id)
      return [applyOutfitLayerSlot(item, layerSlot)]
    })
    let nextItems = selectedItems.filter((item) => item.isBaseLayer || !slot.matches(item))

    if (
      slot.id === 'top' &&
      nextSlotItems.some((item) => item.category === 'dress')
    ) {
      nextItems = nextItems.filter((item) => item.category !== 'bottom')
    }
    if (slot.id === 'bottom' && nextSlotItems.length > 0) {
      nextItems = nextItems.filter((item) => item.category !== 'dress')
    }

    onChange([...nextItems, ...nextSlotItems])
  }

  const confirmSlotItems = (selectedItemIds: string[]) => {
    if (!pickerSlot) return
    applySlotItems(pickerSlot, selectedItemIds)
    setPickerSlot(null)
  }

  const openComposerSlot = (category: OutfitSelectionCategory) => {
    const slotId = category === 'dress' ? 'top' : category
    setPickerSlot(outfitSlots.find((slot) => slot.id === slotId) ?? null)
  }

  // 빠른 담기는 기존 옷을 암묵적으로 교체하지 않는다. 교체는 보드의 칸에서 명시적으로 시작한다.
  const quickItems = studio ? items.filter((item) => {
    if (item.classificationStatus !== 'classified' || selectedItems.some((selected) => selected.id === item.id)) return false
    const slot = outfitSlots.find((candidate) => candidate.id === getOutfitSlotId(item))
    if (!slot) return false
    if (item.category === 'dress' && mainItems.some((selected) => selected.category === 'bottom')) return false
    if (item.category === 'bottom' && mainItems.some((selected) => selected.category === 'dress')) return false
    return mainItems.filter(slot.matches).length < getOutfitSelectionCapacity(slot.id, selectedItems)
  }) : []

  const pickQuickItem = (item: WardrobeItem) => {
    const slot = outfitSlots.find((candidate) => candidate.id === getOutfitSlotId(item))
    if (!slot) return
    const currentIds = mainItems.filter(slot.matches).map((selected) => selected.id)
    const capacity = getOutfitSelectionCapacity(slot.id, selectedItems)
    if (capacity === 1) applySlotItems(slot, [item.id])
    else if (currentIds.length < capacity) applySlotItems(slot, [...currentIds, item.id])
    else setPickerSlot(slot)
  }

  return (
    <>
      <div className={`outfit-styling-layout outfit-styling-layout--board-only ${studio ? 'outfit-styling-layout--detail-studio' : ''} ${className}`} inert={pickerSlot !== null}>
        <div className="outfit-styling-layout__stage scrollbar-hidden">
          <div className="outfit-styling-layout__stage-inner">
            <ComposerLookCanvas
              selectedItems={selectedItems}
              lookLabel="EDIT LOOK"
              lookName={lookName}
              onSlotSelect={openComposerSlot}
              onItemRemove={(item) => onChange(selectedItems.filter((selected) => selected.id !== item.id))}
              baseLayerControl={(
                <OutfitBaseLayerControl
                  items={items}
                  selectedItems={selectedItems}
                  onChange={(baseLayers) => onChange([...baseLayers, ...mainItems])}
                />
              )}
            />
          </div>
        </div>
        {studio && <OutfitCompactWardrobe items={quickItems} selectedCount={selectedItems.length} onPick={pickQuickItem}
          onExpand={(category) => openComposerSlot(category ?? (outfitSlots.find((slot) => quickItems.some((item) => getOutfitSlotId(item) === slot.id))?.id ?? 'top'))} />}
      </div>
      {pickerSlot && (
        <OutfitWardrobePicker
          slot={pickerSlot}
          items={items}
          selectedItems={selectedItems}
          allowAdditionalLayers
          studio={studio}
          onClose={() => setPickerSlot(null)}
          onConfirm={confirmSlotItems}
        />
      )}
    </>
  )
}
