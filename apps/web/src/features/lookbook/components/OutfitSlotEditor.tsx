import { useState } from 'react'
import type { WardrobeItem } from '@closet/types'
import type { OutfitWardrobeItem } from '../types'
import { getOutfitSlotId, type OutfitSelectionCategory } from '../utils/outfitSelection'
import { studioSelection } from '../utils/studioSelection'
import { ComposerLookCanvas } from './ComposerLookCanvas'
import { outfitSlots, type OutfitSlot } from './outfitSlots'
import { OutfitBaseLayerControl } from './OutfitBaseLayerControl'
import type { OutfitColorFilter } from './OutfitItemBrowser'
import { OutfitReplacementPicker } from './OutfitReplacementPicker'
import { StudioWardrobe } from './StudioWardrobe'
import { useStudioRecommendation } from './StudioRecommendation'
import './OutfitStylingLayout.css'

interface OutfitSlotEditorProps {
  items: WardrobeItem[]
  selectedItems: OutfitWardrobeItem[]
  initialSlotId?: OutfitSlot['id']
  onChange: (items: OutfitWardrobeItem[]) => void
  className?: string
  lookName?: string
  expanded?: boolean
  onOpenCloset?: () => void
  onExpandedChange?: (expanded: boolean) => void
}

/** 새 코디와 기존 기록의 공통 편집기. 보드와 빠른 선택, 전체 옷장, 추천에서 같은 칸을 편집한다. */
export function OutfitSlotEditor({
  items, selectedItems, initialSlotId, onChange, className = '', lookName,
  expanded: controlledExpanded, onExpandedChange, onOpenCloset,
}: OutfitSlotEditorProps) {
  const [localExpanded, setLocalExpanded] = useState(false)
  const expanded = controlledExpanded ?? localExpanded
  const setExpanded = onExpandedChange ?? setLocalExpanded
  const [target, setTarget] = useState<OutfitSelectionCategory | null>(initialSlotId ?? null)
  const [replaceId, setReplaceId] = useState<string | null>(null)
  const [color, setColor] = useState<OutfitColorFilter | null>(null)
  // 부모의 전체 해제 또는 복원으로 착장이 바뀌면 이전 교체 대상을 이어 쓰지 않는다.
  const composition = selectedItems.map(item => item.id).join(',')
  const [previousComposition, setPreviousComposition] = useState(composition)
  if (composition !== previousComposition) {
    setPreviousComposition(composition)
    setTarget(null)
    setReplaceId(null)
    setColor(null)
  }
  const selection = studioSelection(items, selectedItems, target, replaceId)
  const { category, candidates, current, replacing, chooseReplacement } = selection
  const slot = outfitSlots.find(slot => category && slot.id === getOutfitSlotId(category))
  const title = slot?.id === 'top' && !selection.hasBottom ? '상의·원피스' : slot?.label ?? '전체'

  function update(next: OutfitWardrobeItem[]) {
    setExpanded(false)
    recommendation.close()
    onChange(next)
  }

  function pick(item: WardrobeItem) {
    const next = selection.pick(item.id)
    if (next) update(next)
  }

  const recommendation = useStudioRecommendation({
    items, selectedItems, candidates, category: selection.recommendationCategory,
    replacementItemId: replacing?.id ?? null, onPick: pick, expanded,
    onOpen: () => { setColor(null); setExpanded(false) },
    onColor: filter => { setColor(filter); setExpanded(true) },
  })

  /** 보드에서는 아래 옷장의 대상만 바꾼다. 전체 화면은 사용자가 펼칠 때 연다. */
  function open(next: OutfitSelectionCategory) {
    recommendation.close()
    setColor(null)
    setTarget(next)
    setReplaceId(null)
    setExpanded(false)
  }

  return (
    <div className={`outfit-styling-layout--studio studio-editor ${className}`}>
      <div className="studio-editor__stage scrollbar-hidden">
        <ComposerLookCanvas selectedItems={selectedItems} lookName={lookName} activeSlot={slot?.id}
          selectableCategories={selection.hasBottom ? ['top'] : ['top', 'dress']}
          onSlotSelect={open}
          onItemRemove={item => update(selectedItems.filter(selected => selected.id !== item.id))}
          baseLayerControl={<OutfitBaseLayerControl items={items} selectedItems={selectedItems}
            onChange={layers => update([...layers, ...selectedItems.filter(item => !item.isBaseLayer)])} />}
        />
      </div>
      <StudioWardrobe onOpenCloset={onOpenCloset} title={title} items={candidates} selectedItems={selectedItems}
        expanded={expanded && !chooseReplacement} onExpandedChange={value => {
          setExpanded(value)
          if (!value) setColor(null)
        }}
        actionLabel={replacing ? '바꾸기' : '추가'} onPick={pick}
        colorFilter={color} onClearColor={() => setColor(null)} action={recommendation.action}>
        {chooseReplacement && category ? (
          <div className="h-[29dvh] shrink-0 bg-surface">
            <OutfitReplacementPicker category={category} items={current}
              onChoose={item => setReplaceId(item.id)} />
          </div>
        ) : recommendation.panel}
      </StudioWardrobe>
      {recommendation.dialogs}
    </div>
  )
}
