import { getKoreaPlannerToday } from '../../plan/utils/plannerWear'
import { StudioWearLabel } from './StudioWearLabel'
import type { WardrobeItem } from '@closet/types'
import { ClosetItemVisual } from '../../closet/components/ClosetItemVisual'

/** 확장된 옷장 안에서 선택한 사진을 작은 필름 스트립으로 확인한다. 사진 전체 구성은 시트를 닫으면 다시 볼 수 있다. */
export function OutfitMiniLook({ items, showWear = false }: { items: WardrobeItem[]; showWear?: boolean }) {
  const today = getKoreaPlannerToday()
  return (
    <section className="outfit-picker-mini-look" aria-label="현재 착장">
      <div className="outfit-picker-mini-look__heading"><span>YOUR LOOK</span><strong>현재 착장</strong><small>{items.length}개</small></div>
      <div className="outfit-picker-mini-look__rail">
        {items.map(item => (
          <div key={item.id} title={item.name}>
            <ClosetItemVisual item={item} compact />
            {showWear && <StudioWearLabel date={item.lastWornAt} today={today} />}
          </div>
        ))}
        {!items.length && <p>선택한 옷이 없어요.</p>}
      </div>
    </section>
  )
}
