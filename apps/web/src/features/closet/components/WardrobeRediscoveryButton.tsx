import { Search, Shirt } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

/** 옷장 목록 도구 행에서 재발견 화면을 연다. 후보는 화면을 열 때 조회한다. */
export function WardrobeRediscoveryButton() {
  const navigate = useNavigate()
  return (
    <button type="button" aria-label="잊고 있던 옷 확인하기" aria-haspopup="dialog" onClick={() => navigate('/closet/rediscovery')}
      title="잊고 있던 옷"
      className="grid size-[44px] shrink-0 place-items-center rounded-[11px] border border-brand-secondary-soft bg-brand-secondary-soft text-brand-secondary-ink hover:border-brand-secondary-ink focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2">
      <span aria-hidden="true" className="relative block size-[28px]">
        <Shirt size={22} strokeWidth={1.8} className="absolute top-[2px] left-[2px]" />
        <span className="absolute right-0 bottom-0 grid size-[16px] place-items-center rounded-full bg-brand-secondary-soft">
          <Search size={12} strokeWidth={2.2} />
        </span>
      </span>
    </button>
  )
}
