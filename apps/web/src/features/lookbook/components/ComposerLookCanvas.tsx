import { getKoreaPlannerToday } from '../../plan/utils/plannerWear'
import { StudioWearLabel } from './StudioWearLabel'
import { useRef, type ReactNode } from 'react'
import type { WardrobeItem } from '@closet/types'
import { Plus, X } from 'lucide-react'
import { ClothingCategoryIcon } from '../../../components/ClothingCategoryIcon'
import { ArchivedWardrobeItemBadge } from '../../closet/components/ArchivedWardrobeItemBadge'
import { ClosetItemVisual } from '../../closet/components/ClosetItemVisual'
import { getOutfitSelectionCategory, outfitSelectionLabels, type OutfitSelectionCategory } from '../utils/outfitSelection'
import type { OutfitWardrobeItem } from '../types'
import { outfitSlots, type OutfitSlot } from './outfitSlots'
import './ComposerLookCanvas.css'

interface ComposerLookCanvasProps {
  activeSlot?: OutfitSlot['id']
  selectedItems: OutfitWardrobeItem[]
  baseLayerControl?: ReactNode
  /** 조합 보드를 읽을 때 사용할 코디 이름. */
  lookName?: string
  /** 원피스를 함께 고를 수 있을 때 상의 칸에 표시한다. */
  selectableCategories?: OutfitSelectionCategory[]
  className?: string
  /** 칸을 누르면 아래 옷장을 해당 종류로 전환하도록 부모에 전달한다. 선택된 옷의 교체나 저장은 여기서 수행하지 않는다. */
  onSlotSelect?: (category: OutfitSelectionCategory) => void
  /** 착장 보드의 개별 제거 버튼을 누르면 해당 옷을 부모에 전달한다. */
  onItemRemove?: (item: WardrobeItem) => void
}

function ComposerLookSlot({
  slot,
  items,
  active,
  canSelectDress,
  onSelect,
  onRemove,
}: {
  slot: OutfitSlot
  items: WardrobeItem[]
  active: boolean
  canSelectDress: boolean
  onSelect?: (category: OutfitSelectionCategory) => void
  onRemove?: (item: WardrobeItem) => void
}) {
  const slotActionRef = useRef<HTMLButtonElement>(null)
  const isEmpty = items.length === 0
  const isDress = slot.id === 'top' && items[0]?.category === 'dress'
  const label = isDress ? '원피스' : isEmpty && canSelectDress ? '상의·원피스' : slot.label
  const category = isDress ? 'dress' : slot.id
  const itemNames = items.map((item) => item.name).join(', ')

  return (
    <div
      className={`composer-look-canvas__slot composer-look-canvas__slot--${slot.id}${isDress ? ' composer-look-canvas__slot--dress' : ''}`}
      data-empty={isEmpty}
      data-active={active}
    >
      {items.length > 0 && (
        <span className="composer-look-canvas__slot-visual" aria-hidden={!onRemove}>
          {items.map((item) => (
            <span className="composer-look-canvas__visual-item" key={item.id}>
              <ClosetItemVisual item={item} compact={!slot.onBody} />
              {onRemove && <button type="button" className="composer-look-canvas__remove"
                aria-label={`${item.name} 코디에서 빼기`} title={`${item.name} 빼기`}
                onClick={() => {
                  onRemove(item)
                  window.requestAnimationFrame(() => slotActionRef.current?.focus({ preventScroll: true }))
                }}>
                <span><X size={13} strokeWidth={2} aria-hidden="true" /></span>
              </button>}
            </span>
          ))}
        </span>
      )}
      {items.some((item) => item.archivedAt) && (
        <ArchivedWardrobeItemBadge compact className="absolute start-1 top-1" />
      )}
      <span className="composer-look-canvas__slot-caption" aria-hidden="true">
        {isEmpty && <Plus size={12} strokeWidth={1.6} />}
        {label}
        {items.length > 1 && <span>· {items.length}</span>}
      </span>
      {isEmpty && (
        <span className="composer-look-canvas__empty-mark" aria-hidden="true">
          <ClothingCategoryIcon category={slot.iconCategory} size={22} strokeWidth={1.25} />
        </span>
      )}
      {onSelect && (
        <button
          type="button"
          ref={slotActionRef}
          className="composer-look-canvas__slot-action"
          aria-pressed={active}
          onClick={() => onSelect(category)}
          aria-label={
            isEmpty
              ? `${label} 아이템 고르기`
              : `${itemNames}, ${label} 아이템 바꾸기`
          }
        />
      )}
    </div>
  )
}

/** 주요 네 칸은 보드에 고정하고 이너와 추가 칸은 아래에서 바로 열 수 있게 한다. */
export function ComposerLookCanvas({
  selectedItems, baseLayerControl, lookName, activeSlot, selectableCategories, className = '', onSlotSelect, onItemRemove,
}: ComposerLookCanvasProps) {
  const today = getKoreaPlannerToday()
  const hasDress = selectedItems.some(item => item.category === 'dress' && !item.isBaseLayer)
  const title = lookName?.trim() || '새로운 코디'
  const primary = ['outer', 'top', 'shoes', 'bottom']
  const colors = [...new Set(selectedItems.map(item => item.colorHex).filter(Boolean))]
  const renderSlot = (slot: OutfitSlot) => (
    <ComposerLookSlot key={slot.id} slot={slot} active={activeSlot === slot.id}
      items={selectedItems.filter(item => !item.isBaseLayer && slot.matches(item))}
      canSelectDress={slot.id === 'top' && Boolean(selectableCategories?.includes('dress'))}
      onSelect={onSlotSelect} onRemove={onItemRemove} />
  )
  return (
    <section className={`composer-look-canvas ${className}`} aria-label="편집 중인 코디">
      <div role="group" className="composer-look-canvas__board"
        aria-label={`${title} 조합 보드: ${selectedItems.map(item => item.name).join(', ') || '선택한 옷 없음'}`}>
        <div className="composer-look-canvas__paper">
          <div className="composer-look-canvas__heading" aria-hidden="true">
            <span>YOUR LOOK</span>
            {colors.map(color => <i key={color} style={{ backgroundColor: color }} />)}
          </div>
          <div className="composer-look-canvas__composition">
            {outfitSlots.filter(slot => primary.includes(slot.id) && !(hasDress && slot.id === 'bottom')).map(renderSlot)}
          </div>
        </div>
        {selectedItems.length > 0 && (
          <ul aria-label="담은 옷 착용 기록" className="studio-selected-wear">
            {selectedItems.map(item => (
              <li key={item.id}>
                <span className="truncate">
                  <b>{item.isBaseLayer ? '이너' : outfitSelectionLabels[getOutfitSelectionCategory(item) ?? 'other']}</b> {item.name}
                </span>
                <StudioWearLabel date={item.lastWornAt} today={today} />
              </li>
            ))}
          </ul>
        )}
        <div className="composer-look-canvas__extras">
          {baseLayerControl}
          {outfitSlots.filter(slot => !primary.includes(slot.id)).map(renderSlot)}
        </div>
      </div>
    </section>
  )
}
