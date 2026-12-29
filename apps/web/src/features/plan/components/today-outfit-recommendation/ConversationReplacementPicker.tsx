import { Check, ChevronLeft, LoaderCircle } from 'lucide-react'
import type { WardrobeItem } from '@closet/types'
import { useLayoutEffect, useRef, useState } from 'react'
import { ClosetItemVisual } from '../../../closet/components/ClosetItemVisual'
import { closetCategoryLabels } from '../../../closet/constants'
import { useOutfitReplacements, type ReplacementContext } from '../../api/outfitReplacements'
import type { OutfitRequest, ConversationChoice } from '../../utils/conversationOutfit'
import type { parseConversationReplacement } from '../../utils/conversationReplacement'

export type Swap = Extract<ReturnType<typeof parseConversationReplacement>, { kind: 'swap' }>

interface PickerProps {
  context: ReplacementContext
  wardrobe: WardrobeItem[]
  choice: ConversationChoice
  request: OutfitRequest
  swap: Swap
  onApply: (choice: ConversationChoice) => void
  onClose: () => void
}

/** 사진과 직접 입력 모두 한 자리만 요청한다. 다른 종류를 명시한 경우 그 자리의 이전 조건만 해제한다. */
export function ConversationReplacementPicker({ context, wardrobe, choice, request, swap, onApply, onClose }: PickerProps) {
  const { targetItemId, allowedItemIds, brightness, warmer } = swap
  const current = choice.items.find(item => item.id === targetItemId)!
  const label = current.category ? closetCategoryLabels[current.category] : '옷'
  const dialog = useRef<HTMLDialogElement>(null)
  const [filter, setFilter] = useState('전체')
  const [selected, setSelected] = useState<string>()
  const filters = { ...request.filters }
  if (allowedItemIds) {
    filters.requiredItemIds = filters.requiredItemIds.filter(id => id !== targetItemId)
    if (filters.candidateItemIds?.includes(targetItemId)) delete filters.candidateItemIds
  }
  const query = useOutfitReplacements(context, filters, choice.items.map(item => item.id), targetItemId)
  const byId = new Map(wardrobe.map(item => [item.id, item]))
  const allowed = allowedItemIds && new Set(allowedItemIds)
  const candidates = (query.data ?? []).flatMap(option => {
    const item = byId.get(option.itemId)
    if (!item || item.archivedAt || (allowed && !allowed.has(item.id)) ||
      (warmer && !option.warmer) || (brightness && option.brightness !== brightness)) return []
    const tags = [item.subcategory, option.warmer && '더 따뜻하게',
      option.brightness === 'lighter' && '더 밝게', option.brightness === 'darker' && '더 어둡게']
      .filter((tag): tag is string => Boolean(tag))
    return [{ item, option, tags }]
  })
  const tags = [...new Set(['더 밝게', '더 어둡게', '더 따뜻하게', ...candidates.flatMap(row => row.tags)])]
    .filter(tag => candidates.some(row => row.tags.includes(tag)) && !candidates.every(row => row.tags.includes(tag)))
  const visible = candidates.filter(row => filter === '전체' || row.tags.includes(filter))
  const preview = visible.find(row => row.item.id === selected) ?? visible[0]
  const items = choice.items.map(item => item.id === targetItemId && preview ? preview.item : item)

  useLayoutEffect(() => {
    const sheet = dialog.current!
    sheet.showModal()
    return () => sheet.close()
  }, [])

  function apply() {
    if (!preview) return
    const { headline, summary, reasons, colorSchemeApplied } = preview.option
    const picked = (choice.changes?.picked ?? []).filter(id => id !== targetItemId)
    const removed = (choice.changes?.removed ?? []).filter(id => id !== preview.item.id)
    if (allowedItemIds) removed.unshift(targetItemId)
    onApply({ ...choice, items, headline, summary, reasons, colorSchemeApplied,
      changes: { previous: choice, picked: [...picked, preview.item.id], removed } })
  }

  return <dialog ref={dialog} role="dialog" aria-label={label + ' 바꾸기'} aria-modal="true"
    onCancel={event => { event.preventDefault(); onClose() }}
    onKeyDown={event => { if (event.key === 'Escape') event.stopPropagation() }}
    onClick={event => { if (event.target === event.currentTarget) onClose() }}
    className="ai-recommendation-sheet ai-recommendation-sheet--flow fixed inset-x-0 top-auto bottom-0 mx-auto mb-0 w-full max-w-xl overflow-hidden rounded-t-[1.75rem] border border-line bg-surface p-0 text-ink backdrop:bg-ink/20">
    <section className="flex h-full flex-col px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
      <header className="flex min-h-14 shrink-0 items-center gap-1 border-b border-line">
        <button type="button" aria-label="교체 취소" onClick={onClose} className="-ml-2 grid size-11 place-items-center"><ChevronLeft size={20} /></button>
        <h2 className="text-base font-bold">{label} 바꾸기</h2>
        <span className="ml-auto text-xs font-semibold text-accent">사용권 차감 없음</span>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-3">
        <div className="flex gap-1.5" role="group" aria-label="교체 미리보기">
          {items.map(item => <div key={item.id} className="min-w-0 flex-1">
            <div className={'grid h-[clamp(4rem,12dvh,6.5rem)] place-items-center overflow-hidden rounded-xl bg-canvas ' +
              (item === preview?.item ? 'ring-2 ring-accent ring-inset' : '')}>
              <ClosetItemVisual item={item} compact />
            </div>
            <span className="mt-1 block truncate text-center text-xs">{item.name}</span>
          </div>)}
        </div>
        <p className="mt-4 text-sm font-bold break-keep wrap-anywhere">{current.name} 대신 입을 옷</p>
        {!context.ready ? <p role="status" className="mt-3 text-sm">일정과 날씨를 확인한 뒤 다시 열어 주세요.</p>
          : query.isPending ? <p role="status" className="mt-3 flex items-center gap-2 text-sm"><LoaderCircle size={16} className="animate-spin" />옷장에서 어울리는 옷을 찾고 있어요.</p>
          : query.isError ? <div role="alert" className="mt-3 text-sm">교체할 옷을 불러오지 못했어요.
            <button type="button" className="min-h-11 px-2 font-bold text-accent" onClick={() => void query.refetch()}>다시 시도</button>
          </div>
          : !candidates.length ? <p role="status" className="mt-3 text-sm">지금 조건에 맞는 다른 옷이 없어요. 원래 코디를 유지할게요.</p>
          : <>
            {tags.length > 0 && <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label="교체 조건">
              {['전체', ...tags].map(tag => <button key={tag} type="button" aria-pressed={filter === tag}
                className="min-h-10 min-w-10 rounded-full border border-line px-2 text-xs font-bold aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-surface"
                onClick={() => { setFilter(tag); setSelected(undefined) }}>{tag}</button>)}
            </div>}
            <div className="mt-2 grid gap-2">
              {visible.map(({ item }) => <button key={item.id} type="button" onClick={() => setSelected(item.id)}
                aria-label={item.name + ' 미리보기'} aria-pressed={item === preview?.item}
                className="flex min-w-0 items-center gap-3 rounded-2xl border border-line p-2 pr-3 text-left aria-pressed:border-accent aria-pressed:bg-brand-secondary-soft">
                <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-canvas"><ClosetItemVisual item={item} compact /></span>
                <span className="min-w-0 flex-1 text-sm font-bold break-keep wrap-anywhere">{item.name}
                  <span className="mt-0.5 block text-xs font-normal text-muted">{[item.colorName, item.subcategory].filter(Boolean).join(' · ')}</span>
                </span>
                {item === preview?.item && <Check className="shrink-0 text-accent" size={18} />}
              </button>)}
            </div>
          </>}
      </div>
      {preview && context.ready && !query.isError ? <button type="button" onClick={apply} className="min-h-12 shrink-0 rounded-xl bg-accent text-sm font-bold text-surface">이 옷으로 바꾸기</button>
        : <button type="button" onClick={onClose} className="min-h-12 shrink-0 rounded-xl bg-canvas text-sm font-bold">코디로 돌아가기</button>}
    </section>
  </dialog>
}
