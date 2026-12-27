import { useNavigate } from 'react-router-dom'
import { useOutfitComposer } from '../contexts/OutfitComposerContext'
import { OutfitSlotEditor } from './OutfitSlotEditor'

/** 새 코디의 화면 전환과 초안 관리는 페이지에 맡기고 모든 편집 경로에 같은 보드와 옷장을 사용한다. */
export function OutfitMatchPanel({ isWardrobeExpanded, onWardrobeExpandedChange }: {
  isWardrobeExpanded: boolean
  onWardrobeExpandedChange: (expanded: boolean) => void
}) {
  const navigate = useNavigate()
  const { items, selectedItems, updateItems } = useOutfitComposer()
  return <OutfitSlotEditor items={items} selectedItems={selectedItems} onChange={updateItems}
    onOpenCloset={() => {
      onWardrobeExpandedChange(false)
      navigate('/closet')
    }}
    expanded={isWardrobeExpanded} onExpandedChange={onWardrobeExpandedChange} />
}
