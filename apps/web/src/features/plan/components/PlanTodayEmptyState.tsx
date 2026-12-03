import { ImagePlus, Images, Shirt } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useWardrobeItemsQuery } from '../../closet/api/wardrobeQueries'
import { useOutfitsQuery } from '../../lookbook/api/lookbookQueries'

interface PlanTodayEmptyStateProps {
  isToday: boolean
  editPath: string
  onChooseOutfit: () => void
}

/** 선택 날짜에 착장이 없을 때만 코디 선택 방법을 제공한다. 다른 날짜와 코디북 사진은 여기에 중복해서 배치하지 않는다. */
export function PlanTodayEmptyState({ isToday, editPath, onChooseOutfit }: PlanTodayEmptyStateProps) {
  const wardrobe = useWardrobeItemsQuery()
  const lookbook = useOutfitsQuery()
  const isLoading = wardrobe.isPending || lookbook.isPending
  const isError = wardrobe.isError || lookbook.isError
  const hasClothes = (wardrobe.data ?? []).some((item) => !item.archivedAt)
  const hasSavedOutfits = (lookbook.data ?? []).length > 0

  return (
    <div className="plan-today-empty decision-workspace">
      <h2 className="sr-only">{isToday ? '오늘 입을 옷을 골라보세요' : '이날 입을 옷을 골라보세요'}</h2>
      {isLoading ? <p role="status" className="plan-decision-status">옷장과 코디북을 확인하고 있어요.</p>
        : isError ? <button type="button" onClick={() => {
          if (wardrobe.isError) void wardrobe.refetch()
          if (lookbook.isError) void lookbook.refetch()
        }} className="today-choice-button today-choice-primary" disabled={wardrobe.isFetching || lookbook.isFetching}>다시 불러오기</button>
          : <div className="decision-options" aria-label="코디 결정 방법">
            {!hasClothes && <Link to="/closet" state={{ openWardrobePhotoPicker: true }} className="decision-option" aria-label="첫 옷 사진 추가">
              <ImagePlus size={18} aria-hidden="true" /><span>첫 옷 사진 추가</span>
            </Link>}
            {hasSavedOutfits && <button type="button" onClick={onChooseOutfit} className="decision-option" aria-label="코디북에서 고르기">
              <Images size={18} aria-hidden="true" /><span>코디북에서 고르기</span>
            </button>}
            {hasClothes && <Link to={editPath} className="decision-option" aria-label={hasSavedOutfits ? '옷 직접 고르기' : '내 옷으로 코디 만들기'}>
              <Shirt size={18} aria-hidden="true" /><span>{hasSavedOutfits ? '옷 직접 고르기' : '내 옷으로 코디 만들기'}</span>
            </Link>}
          </div>}
    </div>
  )
}
