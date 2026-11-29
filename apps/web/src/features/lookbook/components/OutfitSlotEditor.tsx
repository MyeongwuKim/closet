import { useState } from 'react'
import type { WardrobeItem } from '@closet/types'
import { ComposerLookCanvas } from './ComposerLookCanvas'
import { outfitSlots, type OutfitSlot } from './outfitSlots'
import type { OutfitWardrobeItem } from '../types'
import { OutfitBaseLayerControl } from './OutfitBaseLayerControl'
import { OutfitWardrobePicker } from './OutfitWardrobePicker'
import { applyOutfitLayerSlot, getOutfitLayerSlot, type OutfitSelectionCategory } from '../utils/outfitSelection'
import './OutfitStylingLayout.css'

interface OutfitSlotEditorProps {
  items: WardrobeItem[]
  selectedItems: OutfitWardrobeItem[]
  onChange: (items: OutfitWardrobeItem[]) => void
  className?: string
  lookName?: string
}

/** 추천·코디북·플래너·착용 기록에서 같은 코디 보드로 옷과 이너 순서를 편집하고 변경한 구성을 부모에 전달한다. */
export function OutfitSlotEditor({
  items,
  selectedItems,
  onChange,
  className = '',
  lookName,
}: OutfitSlotEditorProps) {
  const [pickerSlot, setPickerSlot] = useState<OutfitSlot | null>(null)
  const mainItems = selectedItems.filter((item) => !item.isBaseLayer)

  /** 현재 선택 칸만 교체한다. 원피스와 하의의 충돌은 정리하며 다른 칸의 소품은 유지한다. */
  const confirmSlotItems = (selectedItemIds: string[]) => {
    if (!pickerSlot) return

    const nextSlotItems = selectedItemIds.flatMap((itemId) => {
      const item = items.find((candidate) => candidate.id === itemId)
      if (!item) return []
      const slot = getOutfitLayerSlot(item, pickerSlot.id)
      return [applyOutfitLayerSlot(item, slot)]
    })
    let nextItems = selectedItems.filter((item) => item.isBaseLayer || !pickerSlot.matches(item))

    if (
      pickerSlot.id === 'top' &&
      nextSlotItems.some((item) => item.category === 'dress')
    ) {
      nextItems = nextItems.filter((item) => item.category !== 'bottom')
    }
    if (pickerSlot.id === 'bottom' && nextSlotItems.length > 0) {
      nextItems = nextItems.filter((item) => item.category !== 'dress')
    }

    onChange([...nextItems, ...nextSlotItems])
    setPickerSlot(null)
  }

  const openComposerSlot = (category: OutfitSelectionCategory) => {
    const slotId = category === 'dress' ? 'top' : category
    setPickerSlot(outfitSlots.find((slot) => slot.id === slotId) ?? null)
  }

  return (
    <>
      <div className={`outfit-styling-layout outfit-styling-layout--board-only ${className}`} inert={pickerSlot !== null}>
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
      </div>
      {pickerSlot && (
        <OutfitWardrobePicker
          slot={pickerSlot}
          items={items}
          selectedItems={selectedItems}
          allowAdditionalLayers
          onClose={() => setPickerSlot(null)}
          onConfirm={confirmSlotItems}
        />
      )}
    </>
  )
}
