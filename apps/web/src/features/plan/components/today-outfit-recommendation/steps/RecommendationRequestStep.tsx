import { ChevronLeft } from 'lucide-react'
import type { WardrobeItem } from '@closet/types'
import { useWardrobeItemsQuery } from '../../../../closet/api/wardrobeQueries'
import { ClosetItemVisual } from '../../../../closet/components/ClosetItemVisual'
import { AiCreditActionButton } from '../../../../lookbook/components/AiCreditActionButton'
import { PreviewCreditSummary } from '../../../../lookbook/components/PreviewCreditSummary'
import { matchRequest } from '../matchRequest'

interface RequestProps {
  text: string
  pickedId?: string
  onPick: (id: string) => void
  onChange: (text: string) => void
  onSelect: (item: WardrobeItem) => void
  onBack: () => void
}

/** 입력은 기기에서만 검색하고 사용자가 확인한 기준 옷으로 추천을 시작한다. */
export function RecommendationRequestStep({ text, pickedId, onPick, onChange, onSelect, onBack }: RequestProps) {
  const wardrobe = useWardrobeItemsQuery(true)
  const matches = text.trim() ? matchRequest(text, wardrobe.data ?? []) : []
  const picked = matches.find(item => item.id === pickedId) ?? matches[0]

  return (
    <section className="flex h-full min-h-0 flex-col gap-3 [@media(max-height:620px)]:h-auto">
      <button type="button" className="inline-flex min-h-9 items-center gap-1 self-start text-sm font-bold" onClick={onBack}>
        <ChevronLeft size={16} /> 추천 방식
      </button>
      <label className="text-lg font-semibold" htmlFor="outfit-request">입고 싶은 옷 찾기</label>
      <input id="outfit-request" type="search" maxLength={120} value={text}
        placeholder="예: 검은색 아우터"
        className="w-full rounded-xl border border-line bg-canvas px-3 py-3 text-base focus:outline-accent"
        onChange={event => onChange(event.target.value)} />
      <p role="status" className="text-sm text-muted">
        {wardrobe.isError ? '옷장을 불러오지 못했어요.' : wardrobe.isLoading ? '옷장을 확인하고 있어요.'
          : !text.trim() ? '색상, 종류, 옷 이름으로 검색하세요.'
          : picked ? `검색 결과 ${matches.length}벌 · 한 벌 선택`
          : '맞는 옷이 없어요. 다른 검색어를 입력하세요.'}
      </p>
      {wardrobe.isError && <button type="button" onClick={() => void wardrobe.refetch()}>다시 불러오기</button>}
      <div className="min-h-16 flex-1 space-y-2 overflow-y-auto">
        {!wardrobe.isError && matches.map(item => (
          <button type="button" key={item.id} aria-pressed={picked?.id === item.id}
            onClick={() => onPick(item.id)}
            className="flex w-full items-center gap-3 rounded-xl border border-line p-2 text-left aria-pressed:border-ink aria-pressed:bg-canvas">
            <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface"><ClosetItemVisual item={item} compact /></span>
            <span className="min-w-0 flex-1 truncate text-sm font-bold">{item.name}</span>
            {picked?.id === item.id && <span className="pr-1 text-xs font-bold">선택됨</span>}
          </button>
        ))}
      </div>
      {picked && !wardrobe.isError && <>
        <PreviewCreditSummary kind="recommendation" />
        <AiCreditActionButton confirmInQuery hasCreditSummary kind="recommendation" label="이 옷으로 최대 3가지 코디 추천" adLabel="광고 보고 추천받기"
          onClick={() => onSelect(picked)} className="min-h-12 w-full rounded-xl bg-brand-secondary text-sm font-bold text-ink" />
      </>}
    </section>
  )
}
