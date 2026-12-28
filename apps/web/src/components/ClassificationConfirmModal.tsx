import { lockRegistrationScroll } from '../features/closet/utils/registrationScrollLock'
import { useEffect, useRef, useState } from 'react'
import { trapDialogFocus } from '../lib/dialogFocus'
import type { FormEvent } from 'react'
import type {
  ClothingCategory,
  ColorMode,
  FashionItemAttributes,
  Season,
  WardrobeItem,
} from '@closet/types'
import { ChevronLeft, ChevronRight, Expand, Pencil, Sparkles } from 'lucide-react'
import {
  useUiStore,
  type ClassificationCandidate,
} from '../stores/useUiStore'
import { closetCategoryLabels, closetSubcategoryOptions } from '../features/closet/constants'
import { OptionPickerField } from './OptionPickerField'
import { RegistrationSeasonSelect } from '../features/closet/components/RegistrationSeasonSelect'
import { RegistrationSize } from '../features/closet/components/RegistrationSize'
import { RegistrationDetails } from '../features/closet/components/RegistrationDetails'
import { RegistrationSheet } from '../features/closet/components/RegistrationSheet'
import { WardrobeSavingOverlay } from './WardrobeSavingOverlay'
import {
  SimilarWardrobeItems,
  type WardrobeComparisonCatalog,
} from '../features/closet/components/SimilarWardrobeItems'
import { CategoryMultiSelectField } from '../features/closet/components/CategoryMultiSelectField'
import type { WardrobeRegistrationDraft } from '../features/closet/utils/wardrobeRegistration'
import { useWardrobePhotoCutout } from '../features/closet/hooks/useWardrobePhotoCutout'
import {
  fashionAttributesFromItem,
  mergeEditableFashionAttributes,
} from '../features/closet/utils/fashionAttributes'
import {
  emptyGarmentSize,
  garmentSizeFromItem,
  toGarmentSizeInput,
  type GarmentSizeFormValue,
  type GarmentSizeInput,
} from '../features/closet/utils/garmentSize'

const colorModeLabels: Record<ColorMode, string> = {
  solid: '단색',
  patterned: '패턴',
  multicolor: '다색',
}

interface ClassificationConfirmModalProps {
  initialDraft?: WardrobeRegistrationDraft
  onDismiss?: () => void
  candidate: ClassificationCandidate
  wardrobeItems: WardrobeItem[]
  wardrobeComparison: WardrobeComparisonCatalog
  onConfirm: (
    itemId: string,
    result: {
      name: string
      brandName: string | null
      storageLocation: string | null
      category: ClothingCategory
      additionalCategories: ClothingCategory[]
      subcategory: string
      colorName: string
      colorDetailName: string | null
      colorHex: string
      colorMode: ColorMode | null
      fashionAttributes: FashionItemAttributes
      seasons: Season[]
      tags: string[]
    } & GarmentSizeInput,
  ) => Promise<void>
}

/** 한 벌의 분석 결과를 확인한다. 단건 등록과 일괄 등록의 개별 수정에서 같은 초안과 저장 검사를 사용한다. */
export function ClassificationConfirmModal({
  candidate,
  initialDraft,
  onDismiss,
  wardrobeItems,
  wardrobeComparison,
  onConfirm,
}: ClassificationConfirmModalProps) {
  const dialogRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    dialogRef.current?.focus({ preventScroll: true })
    return () => { if (previous?.isConnected) previous.focus() }
  }, [])
  const completeClassification = useUiStore(
    (state) => state.completeClassification,
  )
  const cancelClassification = useUiStore(
    (state) => state.cancelClassification,
  )
  const [category, setCategory] = useState<ClothingCategory | ''>(
    initialDraft?.category ?? candidate.category ?? '',
  )
  const [additionalCategories, setAdditionalCategories] = useState<
    ClothingCategory[]
  >(initialDraft?.additionalCategories ?? [])
  const [name, setName] = useState(initialDraft?.name ?? candidate.itemName)
  const [brandName, setBrandName] = useState(initialDraft?.brandName ?? '')
  const [storageLocation, setStorageLocation] = useState(initialDraft?.storageLocation ?? '')
  const [subcategory, setSubcategory] = useState(initialDraft?.subcategory ?? candidate.subcategory)
  const [colorName, setColorName] = useState(initialDraft?.colorName ?? candidate.colorName)
  const [seasons, setSeasons] = useState<Season[]>(initialDraft?.seasons ?? [])
  const [fashionAttributes, setFashionAttributes] = useState(() =>
    fashionAttributesFromItem(initialDraft?.fashionAttributes ?? candidate.fashionAttributes),
  )
  const [tags, setTags] = useState<string[]>(initialDraft?.tags ?? [])
  const [garmentSize, setGarmentSize] =
    useState<GarmentSizeFormValue>(() => initialDraft ? garmentSizeFromItem(initialDraft) : emptyGarmentSize)
  const [isSaving, setIsSaving] = useState(false)
  const cutout = useWardrobePhotoCutout(candidate)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [editing, setEditing] = useState(() =>
    candidate.analysisFailed || !category || !subcategory.trim() || !colorName.trim(),
  )
  const missingInfo = !name.trim() || !category || !subcategory.trim() || !colorName.trim()
  const cancel = () => onDismiss ? onDismiss() : cancelClassification(candidate.itemId)

  useEffect(() => {
    const unlockScroll = lockRegistrationScroll()

    const handleKeyDown = (event: KeyboardEvent) => {
      // 업로드·저장이 끝나기 전에는 현재 사진을 유지해 다음 등록 후보로 넘어가지 않는다.
      if (event.key === 'Escape' && !isSaving) { if (onDismiss) onDismiss(); else cancelClassification(candidate.itemId) }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      unlockScroll()
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [cancelClassification, candidate.itemId, isSaving, onDismiss])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSaving || cutout.isProcessing || missingInfo || !category || seasons.length === 0) {
      return
    }

    setIsSaving(true)
    try {
      await onConfirm(candidate.itemId, {
        name: name.trim(),
        brandName: brandName.trim() || null,
        storageLocation: storageLocation.trim() || null,
        category,
        additionalCategories,
        subcategory: subcategory.trim(),
        colorName: colorName.trim(),
        colorDetailName: candidate.colorDetailName.trim() || null,
        colorHex: candidate.colorHex,
        colorMode: candidate.colorMode,
        fashionAttributes: mergeEditableFashionAttributes(
          candidate.fashionAttributes,
          fashionAttributes,
          category,
        ),
        seasons,
        tags,
        ...toGarmentSizeInput(category, garmentSize),
      })
      if (!onDismiss) completeClassification(candidate.itemId)
    } catch {
      setIsSaving(false)
    }
  }

  const changeCategories = (nextCategories: ClothingCategory[]) => {
    const [nextCategory, ...nextAdditionalCategories] = nextCategories
    if (!nextCategory) return

    if (
      nextCategory !== category &&
      !closetSubcategoryOptions[nextCategory].includes(subcategory)
    ) {
      setSubcategory(closetSubcategoryOptions[nextCategory][0] ?? '')
    }
    setCategory(nextCategory)
    setAdditionalCategories(nextAdditionalCategories)
  }

  const promoteCandidateCategory = (
    nextCategory: ClothingCategory,
    nextSubcategory: string,
  ) => {
    const currentCategories = category
      ? [category, ...additionalCategories]
      : additionalCategories
    setCategory(nextCategory)
    setAdditionalCategories(
      currentCategories
        .filter((currentCategory) => currentCategory !== nextCategory)
        .slice(0, 2),
    )
    setSubcategory(nextSubcategory)
  }

  return (
    <section
      ref={dialogRef}
      tabIndex={-1}
      onKeyDown={(event) => trapDialogFocus(event, dialogRef.current)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="classification-modal-title"
      className="classification-page-enter fixed inset-0 z-[80] flex h-dvh flex-col overflow-hidden bg-canvas text-ink outline-none"
    >
      <header className="shrink-0 border-b border-line pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 max-w-xl items-center gap-1 pr-5 pl-2">
          <button type="button" onClick={cancel} disabled={isSaving}
            className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-surface" aria-label="옷 추가 취소">
            <ChevronLeft size={22} />
          </button>
          <h2 id="classification-modal-title" className="text-lg font-bold tracking-tight">
            {onDismiss ? '옷 정보 확인' : '옷 등록'}
            {!onDismiss && <span className="sr-only"> AI 분석 결과</span>}
          </h2>
          <span className="ml-auto flex items-center gap-1.5 text-xs font-semibold text-brand-secondary-ink">
            {candidate.analysisFailed ? '수동 확인 필요' : <><Sparkles size={15} /> AI 분석 완료</>}
          </span>
        </div>
      </header>

      <form className="flex min-h-0 flex-1 flex-col" onSubmit={handleSubmit}>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <fieldset disabled={isSaving} className="mx-auto min-w-0 max-w-xl px-4 py-2 min-[370px]:px-5 min-[370px]:py-3 sm:py-5">
            <div className="relative h-[clamp(7rem,calc(100dvh-35rem),16rem)] overflow-hidden rounded-2xl bg-[#edeae3]">
              <button type="button" className="relative h-full w-full p-2" onClick={() => setPreviewOpen(true)} aria-label="옷 사진 크게 보기">
                <img src={candidate.imageUrl} alt={candidate.itemName} className="detail-image-enter h-full w-full object-contain" />
                <span className="absolute right-1 bottom-1 grid size-11 place-items-center">
                  <Expand size={32} className="rounded-full bg-surface/95 p-2" />
                </span>
              </button>
              {cutout.canRemoveBackground && (
                <button type="button" disabled={cutout.isProcessing}
                  onClick={cutout.hasCutout ? cutout.restorePhoto : () => void cutout.removeBackground()}
                  className="absolute bottom-1 left-2 min-h-11 text-xs font-semibold text-accent disabled:opacity-60">
                  <span className="rounded-full bg-surface/95 px-3 py-2">
                    {cutout.isProcessing ? '배경 제거 중…' : cutout.hasCutout
                      ? candidate.preparedImageUrl ? '자른 사진으로 돌아가기' : '원본으로 돌아가기'
                      : '배경 제거'}
                  </span>
                </button>
              )}
            </div>
            {cutout.error && <p role="status" className="mt-1 text-xs text-muted">{cutout.error}</p>}
            {previewOpen && (
              <RegistrationSheet title="옷 사진" onClose={() => setPreviewOpen(false)}>
                <img src={candidate.imageUrl} alt={candidate.itemName} className="max-h-[68dvh] w-full object-contain" />
              </RegistrationSheet>
            )}

            <div className="border-b border-line pt-1.5 pb-3">
              {candidate.analysisFailed && <p className="mt-2 text-sm font-semibold">옷 정보를 직접 확인해주세요</p>}
              <div className="flex items-center gap-3">
                <input type="text" aria-label="아이템 이름" value={name} onChange={(event) => setName(event.target.value)}
                  placeholder="아이템 이름" maxLength={40} required
                  className="h-11 min-w-0 flex-1 truncate text-xl font-bold tracking-tight focus-visible:outline-accent" />
                <button type="button" aria-expanded={editing} onClick={() => setEditing(!editing)}
                  className="flex min-h-11 items-center gap-1 text-sm font-semibold text-accent">
                  <Pencil size={15} /> {editing ? '접기' : '수정'}
                </button>
              </div>
              {!editing ? (
                <button type="button" onClick={() => setEditing(true)} className="-mb-2 flex min-h-9 w-full min-w-0 items-center gap-1.5 text-left text-sm text-muted">
                  {category && closetCategoryLabels[category]} <ChevronRight size={13} />
                  <span className="truncate">{subcategory || '세부 종류 선택'}</span>
                  <span className="mx-1 h-3 border-l border-line" />
                  {!candidate.analysisFailed && colorName.trim() === candidate.colorName.trim() && (
                    <span aria-hidden className="size-3.5 shrink-0 rounded-full border border-black/10" style={{ backgroundColor: candidate.colorHex }} />
                  )}
                  <span className="truncate">{colorName || '대표 색상 입력'}</span>
                </button>
              ) : (
                <div className="mt-2 grid gap-4">
                  <CategoryMultiSelectField
                    value={category ? [category, ...additionalCategories] : []}
                    onChange={changeCategories}
                    required
                  />

                  <OptionPickerField
                    label="세부 종류"
                    value={subcategory}
                    options={(category
                      ? closetSubcategoryOptions[category]
                      : []
                    ).map((option) => ({ value: option, label: option }))}
                    placeholder={
                      category
                        ? '세부 종류를 선택해주세요'
                        : '카테고리를 먼저 선택해주세요'
                    }
                    onChange={setSubcategory}
                    disabled={!category}
                    required
                  />

                  <label className="grid gap-2 text-sm font-bold">
                    대표 색상
                    <input
                      type="text"
                      value={colorName}
                      onChange={(event) => setColorName(event.target.value)}
                      placeholder="예: 차콜, 크림, 네이비"
                      maxLength={30}
                      className="h-12 rounded-xl border border-line bg-white px-3 text-ink outline-none focus:border-accent"
                      required
                    />
                    <span className="text-xs font-normal leading-5 text-muted">
                      {candidate.analysisFailed ? '옷의 대표 색상을 적어주세요.' : 'AI가 찾은 색상을 직접 바꿀 수 있어요.'}
                    </span>
                  </label>

                  {!candidate.analysisFailed && (
                    <section aria-label="AI 색상 분석" className="rounded-xl bg-surface p-3 text-sm">
                      <p className="flex items-center gap-2 font-semibold">
                        <span aria-hidden className="size-5 rounded-full border border-black/10" style={{ backgroundColor: candidate.colorHex }} />
                        {candidate.colorDetailName || candidate.colorName}
                        {candidate.colorMode && <span className="text-xs text-muted">{colorModeLabels[candidate.colorMode]}</span>}
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        HEX {candidate.colorHex.toUpperCase()} · RGB {candidate.colorRgb.join(', ')}
                      </p>
                    </section>
                  )}
                  {!candidate.analysisFailed &&
                    candidate.candidates.length > 0 && (
                      <div>
                        <p className="text-xs font-bold text-muted">
                          판별 상위 후보
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {candidate.candidates.map((item) => (
                            <button
                              type="button"
                              onClick={() => {
                                promoteCandidateCategory(item.category, item.label)
                              }}
                              className="rounded-full border border-line bg-surface px-3 py-2 text-xs font-bold hover:border-accent"
                              key={`${item.category}-${item.subcategory}`}
                            >
                              {item.label} {Math.round(item.score * 100)}%
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                </div>
              )}
            </div>
            <div className="pt-3 pb-2">
              <div className="mb-1 flex items-center justify-between">
                <h3 className="font-bold">입을 계절 <small className="text-xs font-semibold text-brand-secondary-ink">필수</small></h3>
                <span className="text-xs text-muted">여러 개 선택 가능</span>
              </div>
              <RegistrationSeasonSelect value={seasons} onChange={setSeasons} />
            </div>
            <RegistrationSize category={category} value={garmentSize} onChange={setGarmentSize} />
            <RegistrationDetails
              analyzedAttributes={candidate.fashionAttributes}
              fashionAttributes={fashionAttributes} setFashionAttributes={setFashionAttributes}
              brandName={brandName} setBrandName={setBrandName}
              storageLocation={storageLocation} setStorageLocation={setStorageLocation}
              tags={tags} setTags={setTags}
              suggestions={wardrobeItems.flatMap((item) => item.tags)}
              disabled={isSaving}
            />
            {!candidate.analysisFailed && category && subcategory.trim() && (
              <SimilarWardrobeItems
                imageUrl={candidate.imageUrl}
                itemName={name}
                category={category}
                subcategory={subcategory}
                colorName={colorName}
                colorHex={candidate.colorHex}
                colorMode={candidate.colorMode}
                fashionAttributes={mergeEditableFashionAttributes(
                  candidate.fashionAttributes,
                  fashionAttributes,
                  category,
                )}
                catalog={wardrobeComparison}
              />
            )}
          </fieldset>
        </div>
        <footer className="shrink-0 border-t border-line bg-surface px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] min-[370px]:px-5">
          <div className="mx-auto max-w-[33.5rem]">
            <button type="submit" disabled={isSaving || cutout.isProcessing || missingInfo || seasons.length === 0}
              className="min-h-12 w-full rounded-xl bg-ink px-3 py-3 font-bold text-surface disabled:bg-sage disabled:text-muted">
              {isSaving ? '처리 중…' : missingInfo ? '옷 정보를 확인해주세요' : !seasons.length
                ? '입을 계절을 선택해 주세요' : onDismiss ? '목록에 적용' : '옷장에 추가'}
            </button>
          </div>
        </footer>
      </form>
      {isSaving && <WardrobeSavingOverlay />}
    </section>
  )
}
