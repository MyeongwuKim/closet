import { useEffect, useRef, useState } from 'react'
import type { Season } from '@closet/types'
import { ArrowRight, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { ConfirmDialog } from '../../../../components/ConfirmDialog'
import { outfitStyleOptions } from '../../../../constants/styleOptions'
import { getAccessToken } from '../../../../lib/auth'
import { trapDialogFocus } from '../../../../lib/dialogFocus'
import { GraphqlRequestError } from '../../../../lib/graphql'
import { useUiStore } from '../../../../stores/useUiStore'
import { useWardrobeItemsQuery } from '../../../closet/api/wardrobeQueries'
import { useClosetStore } from '../../../closet/stores/useClosetStore'
import { useCreateOutfitMutation, useOutfitsQuery } from '../../../lookbook/api/lookbookQueries'
import { OutfitSaveDialogView } from '../../../lookbook/components/OutfitSaveDialog'
import { OutfitSlotEditor } from '../../../lookbook/components/OutfitSlotEditor'
import { useLookbookStore } from '../../../lookbook/stores/useLookbookStore'
import { createOutfitItemInputs } from '../../../lookbook/utils/createOutfitLayer'
import { findDuplicateOutfit, getOutfitCompletionMessage } from '../../../lookbook/utils/outfitComposition'
import type { RecommendationLookbookDraft } from '../../hooks/useRecommendationPlannerOffer'

/** 추천 결과나 날짜에 저장한 조합을 코디북용 초안으로 복사한다. 이후 편집과 저장은 날짜 코디를 변경하지 않는다. */
export function RecommendationLookbookSave({
  draft,
  onFinish,
}: {
  draft: RecommendationLookbookDraft
  onFinish: () => void
}) {
  const direct = draft.source === 'direct'
  const [step, setStep] = useState<'offer' | 'edit' | 'save'>(direct ? 'save' : 'offer')
  const [selectedItems, setSelectedItems] = useState(draft.items)
  const closetItems = useClosetStore((state) => state.items)
  const wardrobe = useWardrobeItemsQuery(step === 'edit')
  const activeItems = (wardrobe.data ?? closetItems).filter((item) => !item.archivedAt)
  const [outfitName, setOutfitName] = useState(() => draft.name.slice(0, 40))
  const [outfitStyle, setOutfitStyle] = useState(draft.style ?? '옷장 추천')
  const [outfitSeasons, setOutfitSeasons] = useState<Season[]>([draft.season])
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const closeEditorRef = useRef<HTMLButtonElement>(null)
  const submittingRef = useRef(false)
  const outfits = useOutfitsQuery(false)
  const createOutfit = useCreateOutfitMutation()
  const pushToast = useUiStore((state) => state.pushToast)
  const addOutfit = useLookbookStore((state) => state.addOutfit)

  const duplicate = findDuplicateOutfit(outfits.data ?? [], selectedItems.map((item) => item.id))
  const saveBlock = duplicate ? '같은 조합이 코디북에 이미 있어요.' : getOutfitCompletionMessage(selectedItems)
  // 동일한 옷도 아우터 위치나 이너 순서에 따라 착장이 달라지므로 저장 입력 전체를 비교한다.
  const itemInputs = createOutfitItemInputs(selectedItems)
  const preview = draft.preview && JSON.stringify(itemInputs) === JSON.stringify(createOutfitItemInputs(draft.items))
    ? draft.preview
    : undefined

  useEffect(() => {
    if (step === 'edit') closeEditorRef.current?.focus({ preventScroll: true })
  }, [step])

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || submittingRef.current) return
      const dialogs = document.querySelectorAll(':is([role="dialog"], [role="alertdialog"])[aria-modal="true"]')
      if (!wrapperRef.current?.contains(dialogs.item(dialogs.length - 1))) return
      event.preventDefault()
      if (step === 'save' && !direct) setStep('edit')
      else onFinish()
    }

    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [direct, onFinish, step])

  async function saveOutfit() {
    const name = outfitName.trim()
    if (saveBlock || !name || !outfitStyle || outfitSeasons.length === 0 || submittingRef.current) return
    if (!draft.token || draft.token !== getAccessToken()) {
      setErrorMessage('로그인 상태가 바뀌었어요. 추천을 다시 열어주세요.')
      return
    }
    submittingRef.current = true
    setErrorMessage(null)

    try {
      const saved = await createOutfit.mutateAsync({
        name,
        style: outfitStyle,
        seasons: outfitSeasons,
        items: itemInputs,
        previewImage: preview,
      })
      if (draft.token !== getAccessToken()) return
      addOutfit(saved)
      pushToast('추천 코디를 코디북에 저장했어요.', 'success')
      onFinish()
    } catch (error) {
      if (draft.token !== getAccessToken()) return
      if (error instanceof GraphqlRequestError && error.code === 'DUPLICATE_OUTFIT') {
        pushToast('같은 조합이 코디북에 이미 있어요.')
        onFinish()
        return
      }
      setErrorMessage(error instanceof Error ? error.message : '코디북에 저장하지 못했어요. 다시 시도해주세요.')
    } finally {
      submittingRef.current = false
    }
  }

  const existingStyles = [...new Set(outfits.data?.map((outfit) => outfit.style))]
    .filter((value) => !outfitStyleOptions.some((option) => option.value === value))
    .map((value) => ({ value, label: value }))

  return createPortal(
    <div ref={wrapperRef}>
      {step === 'offer' ? (
        <ConfirmDialog
          title="코디북에도 추가할까요?"
          description="플래너에 저장했어요. 코디북에 추가하면 다른 날에도 바로 꺼내 쓸 수 있어요."
          confirmLabel="코디북에 추가"
          cancelLabel="나중에"
          tone="accent"
          onCancel={onFinish}
          onConfirm={() => setStep('save')}
        />
      ) : !direct && (
        <section
          role="dialog"
          aria-modal="true"
          aria-label="코디북에 추가할 코디 수정"
          inert={step === 'save'}
          className="fixed inset-0 z-[95] flex h-dvh flex-col overflow-hidden bg-canvas text-ink"
          onKeyDown={(event) => trapDialogFocus(event, event.currentTarget)}
        >
          <header className="shrink-0 border-b border-line pt-[env(safe-area-inset-top)]">
            <div className="mx-auto flex min-h-16 max-w-3xl items-center gap-2 px-3">
              <button ref={closeEditorRef} type="button" aria-label="코디북 추가 취소" className="grid size-11 place-items-center rounded-full hover:bg-surface" onClick={onFinish}>
                <X size={21} />
              </button>
              <div>
                <h2 className="text-base font-semibold">코디북에 추가</h2>
                <p className="text-xs text-muted">플래너에 저장한 코디는 그대로 유지돼요.</p>
              </div>
            </div>
          </header>
          <div className="min-h-0 flex-1">
            <OutfitSlotEditor
              items={activeItems}
              selectedItems={selectedItems}
              onChange={setSelectedItems}
              lookName={outfitName}
            />
          </div>
          <footer className="shrink-0 border-t border-line bg-surface px-4 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
            {saveBlock && <p role="status" className="mb-2 text-center text-xs text-muted">{saveBlock}</p>}
            <button
              type="button"
              disabled={Boolean(saveBlock)}
              className="mx-auto flex min-h-12 w-full max-w-2xl items-center justify-center gap-2 rounded-xl bg-ink text-sm font-semibold text-white disabled:bg-line disabled:text-muted"
              onClick={() => {
                setErrorMessage(null)
                setStep('save')
              }}
            >
              코디 저장하기 <ArrowRight size={16} />
            </button>
          </footer>
        </section>
      )}
      {step === 'save' && (
        <OutfitSaveDialogView
          selectedItems={selectedItems}
          outfitName={outfitName}
          outfitStyle={outfitStyle}
          outfitSeasons={outfitSeasons}
          styleOptions={[...outfitStyleOptions, ...existingStyles]}
          includesPreview={Boolean(preview)}
          isSaving={createOutfit.isPending}
          isPersisting={createOutfit.isPending}
          setOutfitName={setOutfitName}
          setOutfitStyle={setOutfitStyle}
          setOutfitSeasons={setOutfitSeasons}
          saveOutfit={() => void saveOutfit()}
          closeSave={() => {
            if (submittingRef.current) return
            if (direct) onFinish()
            else setStep('edit')
          }}
          backLabel={direct ? '돌아가기' : undefined}
          saveDisabled={Boolean(saveBlock)}
          errorMessage={saveBlock ?? errorMessage}
          seasonDescription="추천을 받은 계절을 먼저 표시해요."
        />
      )}
    </div>,
    document.body,
  )
}
