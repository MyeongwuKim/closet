import type { WardrobeItem } from '@closet/types'
import { ClosetItemVisual } from '../../closet/components/ClosetItemVisual'

/** 확장된 옷장 안에서 선택한 사진을 작은 필름 스트립으로 확인한다. 사진 전체 구성은 시트를 닫으면 다시 볼 수 있다. */
export function OutfitMiniLook({ items }: { items: WardrobeItem[] }) {
  return (
    <section className="outfit-picker-mini-look" aria-label="현재 착장">
      <div className="outfit-picker-mini-look__heading"><span>YOUR LOOK</span><strong>현재 착장</strong><small>{items.length}개</small></div>
      <div className="outfit-picker-mini-look__rail">
        {items.map((item) => <div key={item.id} title={item.name}><ClosetItemVisual item={item} compact /></div>)}
        {!items.length && <p>옷을 고르면 여기에 차곡차곡 담겨요.</p>}
      </div>
    </section>
  )
}
