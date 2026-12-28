import { useKeyboardViewport } from '../hooks/useKeyboardViewport'
import { useId, type Ref } from 'react'
import { Sparkles, X } from 'lucide-react'
import { SeasonMultiSelect } from '../../../components/SeasonMultiSelect'
import { useOutfitComposer, type OutfitComposerSession } from '../contexts/OutfitComposerContext'
import { trapDialogFocus } from '../../../lib/dialogFocus'
import { OutfitMiniLook } from './OutfitMiniLook'
import './OutfitSaveDialog.css'
import { OutfitStyleSelector } from './OutfitStyleSelector'
import { OutfitSavingState } from './OutfitSavingState'

/** 코디 맞춰보기에서 저장 단계가 열렸을 때 편집 세션을 공통 저장 화면에 연결한다. */
export function OutfitSaveDialog({ plannerLabel }: { plannerLabel?: string }) {
  const session = useOutfitComposer()
  return session.isSaveOpen ? <OutfitSaveDialogView {...session} plannerLabel={plannerLabel} /> : null
}

type OutfitSaveDialogViewProps = Pick<OutfitComposerSession,
  | 'selectedItems'
  | 'outfitName'
  | 'outfitStyle'
  | 'outfitSeasons'
  | 'styleOptions'
  | 'includesPreview'
  | 'isSaving'
  | 'isPersisting'
  | 'setOutfitName'
  | 'setOutfitStyle'
  | 'setOutfitSeasons'
  | 'saveOutfit'
  | 'closeSave'
> & {
  dialogRef?: Ref<HTMLDivElement>
  backLabel?: string
  saveDisabled?: boolean
  errorMessage?: string | null
  seasonDescription?: string
  plannerLabel?: string
}

/** 코디북에 저장할 조합과 이름·스타일·계절을 확인한다. 저장 실행과 실패 상태는 호출 화면에서 관리한다. */
export function OutfitSaveDialogView({
  selectedItems,
  outfitName,
  outfitStyle,
  outfitSeasons,
  styleOptions,
  includesPreview,
  isSaving,
  isPersisting,
  setOutfitName,
  setOutfitStyle,
  setOutfitSeasons,
  saveOutfit,
  closeSave,
  dialogRef,
  backLabel = '코디 수정',
  saveDisabled,
  errorMessage,
  seasonDescription = '함께 입기 좋은 계절을 선택하세요.',
  plannerLabel,
}: OutfitSaveDialogViewProps) {
  const titleId = useId()
  const formId = useId()
  const viewport = useKeyboardViewport()

  return (
    <div
      ref={dialogRef}
      style={viewport}
      data-keyboard={viewport ? true : undefined}
      className="option-picker-backdrop fixed inset-0 z-[120] flex items-end justify-center bg-ink/35 text-ink sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-busy={isSaving}
      onKeyDown={(event) => {
        if (event.key === 'Tab') {
          event.stopPropagation()
          trapDialogFocus(event, event.currentTarget)
        }
        if (event.key === 'Escape') {
          event.stopPropagation()
          if (!isSaving) closeSave()
        }
      }}
      onMouseDown={(event) => {
        if (!isSaving && event.target === event.currentTarget) closeSave()
      }}
    >
      <div className="outfit-save-sheet option-sheet-enter flex h-[42rem] max-h-[min(90dvh,100%)] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-surface shadow-2xl sm:rounded-3xl">
        <div aria-hidden="true" className="mx-auto mt-2.5 h-1 w-9 shrink-0 rounded-full bg-line sm:hidden" />
        <header className="flex shrink-0 items-center gap-3 px-4 py-2 sm:pt-4">
          <h2 id={titleId} className="min-w-0 flex-1 text-lg font-semibold tracking-tight">
            {plannerLabel ? '플래너에 넣을 코디' : '이 코디를 저장할까요?'}
          </h2>
          <button
            type="button"
            onClick={closeSave}
            disabled={isSaving}
            autoFocus
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-canvas hover:text-ink disabled:opacity-40"
            aria-label="코디 저장 닫기"
          >
            <X size={18} />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
          {isSaving ? (
            <OutfitSavingState isPersisting={isPersisting} />
          ) : (
            <section aria-label="코디 정보" className="grid min-w-0 gap-4">
              <OutfitMiniLook items={selectedItems} />
              <label className="grid min-w-0 gap-2 text-[13px] font-semibold">
                코디 이름
                <input
                  form={formId}
                  type="text"
                  value={outfitName}
                  onChange={(event) => setOutfitName(event.target.value)}
                  placeholder="예: 주말의 편안한 코디"
                  maxLength={40}
                  className="h-11 min-w-0 rounded-xl border border-line bg-canvas px-3 text-base outline-none transition focus:border-accent"
                  required={!plannerLabel}
                />
              </label>

              <fieldset className="min-w-0">
                <legend className="text-[13px] font-semibold">코디 스타일</legend>
                <div className="mt-2">
                  <OutfitStyleSelector
                    value={outfitStyle}
                    options={styleOptions}
                    onChange={setOutfitStyle}
                  />
                </div>
              </fieldset>

              <fieldset className="min-w-0">
                <legend className="text-[13px] font-semibold">입을 계절</legend>
                <p className="mt-1 text-[11px] text-muted">
                  {seasonDescription}
                </p>
                <div className="mt-2">
                  <SeasonMultiSelect
                    value={outfitSeasons}
                    onChange={setOutfitSeasons}
                  />
                </div>
              </fieldset>

              {includesPreview && (
                <div className="flex items-center gap-2 rounded-xl bg-sage px-3 py-2.5 text-[11px] font-bold text-ink">
                  <Sparkles size={14} className="shrink-0 text-accent" />
                  AI 룩북도 함께 저장돼요.
                </div>
              )}
            </section>
          )}
        </div>

        {errorMessage && <p role="alert" className="px-4 pb-2 text-xs font-semibold text-danger">{errorMessage}</p>}
        {/* 새 스타일 입력창은 독립된 form이므로 코디 이름만 아래 저장 폼에 연결한다. */}
        <form
          id={formId}
          className="grid shrink-0 grid-cols-[1fr_2fr] gap-2 border-t border-line px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
          onSubmit={(event) => {
            event.preventDefault()
            if (!isSaving && !saveDisabled) saveOutfit()
          }}
        >
          <button
            type="button"
            onClick={closeSave}
            disabled={isSaving}
            className="rounded-xl border border-line bg-canvas px-3 py-3 text-xs font-bold disabled:opacity-40"
          >
            {backLabel}
          </button>
          <button
            type="submit"
            disabled={
              isSaving || saveDisabled || (!plannerLabel && (!outfitName.trim() || !outfitStyle || outfitSeasons.length === 0))
            }
            className="rounded-xl bg-ink px-3 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isSaving
              ? '저장 중…'
              : plannerLabel ?? (!outfitName.trim()
                ? '이름을 입력해주세요'
                : !outfitStyle
                  ? '스타일을 골라주세요'
                  : outfitSeasons.length === 0
                    ? '계절을 골라주세요'
                    : includesPreview
                      ? 'AI 룩북과 함께 저장'
                      : '코디북에 저장')}
          </button>
        </form>
      </div>
    </div>
  )
}
