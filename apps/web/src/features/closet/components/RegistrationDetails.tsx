import type { FashionItemAttributes, FashionMaterial, FashionWarmth } from '@closet/types'
import { Check, CircleCheck, Plus, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useWardrobeBrandOptionsQuery } from '../api/wardrobeQueries'
import {
  fashionAttributesFromItem,
  fashionMaterialLabels,
  fashionWarmthLabels,
  type EditableFashionAttributes,
} from '../utils/fashionAttributes'
import { getWardrobeBrandOptions, normalizeWardrobeBrand } from '../utils/wardrobeBrands'
import { RegistrationIcon } from './RegistrationIcon'
import { RegistrationSheet } from './RegistrationSheet'
import { WardrobeStorageLocationField } from './WardrobeStorageLocationField'
import { WardrobeTagField } from './WardrobeTagField'
import './RegistrationDetails.css'

interface RegistrationDetailsProps {
  /** 기존 옷에 저장된 값은 사진 분석 결과와 구분한다. */
  savedValues?: boolean
  analyzedAttributes: FashionItemAttributes | null
  fashionAttributes: EditableFashionAttributes
  setFashionAttributes: (value: EditableFashionAttributes) => void
  brandName: string
  setBrandName: (brand: string) => void
  storageLocation: string
  setStorageLocation: (location: string) => void
  tags: string[]
  setTags: (tags: string[]) => void
  suggestions: string[]
  disabled: boolean
}

type Detail = 'material' | 'warmth' | 'brand' | 'storage' | 'tags'
const shortWarmth = { light: '얇음', medium: '보통', heavy: '두꺼움', unknown: '' }

/** 등록할 옷의 선택 정보를 요약한다. 사진에서 추정한 값과 다른 소재·보온감에는 수정 표시를 붙인다. */
export function RegistrationDetails({
  savedValues = false, analyzedAttributes, fashionAttributes, setFashionAttributes,
  brandName, setBrandName, storageLocation, setStorageLocation,
  tags, setTags, suggestions, disabled,
}: RegistrationDetailsProps) {
  const [open, setOpen] = useState<Detail | null>(null)
  const { material, warmth } = fashionAttributes
  const analyzed = fashionAttributesFromItem(analyzedAttributes)
  const changed = material !== analyzed.material || warmth !== analyzed.warmth
  const hasAnalysis = analyzed.material !== 'unknown' || analyzed.warmth !== 'unknown'
  const details = [
    { key: 'material', icon: material, label: '소재', value: material === 'unknown' ? '' : fashionMaterialLabels[material], edited: material !== analyzed.material },
    { key: 'warmth', icon: warmth, label: '보온감', value: shortWarmth[warmth], edited: warmth !== analyzed.warmth },
    { key: 'brand', icon: 'brand', label: '브랜드', value: brandName, edited: !!brandName },
    { key: 'storage', icon: 'storage', label: '보관 위치', value: storageLocation, edited: !!storageLocation },
    { key: 'tags', icon: 'tags', label: '태그', value: tags.join(', '), edited: !!tags.length },
  ] as const
  const close = () => setOpen(null)

  return (
    <section className="registration-details" aria-label="상세 정보">
      <div className="mb-2 flex items-center justify-between gap-1">
        <h3 className="text-base font-bold">상세 정보 <small className="text-xs font-normal text-muted">선택</small></h3>
        <span className="flex items-center gap-1 text-xs text-accent">
          {changed ? <><CircleCheck size={14} /> 직접 수정한 항목</>
            : savedValues ? '아이콘을 눌러 수정'
            : hasAnalysis ? <><Sparkles size={14} /> AI가 추정한 정보</>
            : '아이콘을 눌러 추가'}
        </span>
      </div>
      <div className="grid grid-cols-5">
        {details.map(({ key, icon, label, value, edited }) => (
          <button
            type="button" key={key} disabled={disabled}
            className="flex min-w-0 flex-col items-center gap-1.5 rounded-xl py-0.5"
            aria-label={`${label} ${value || '추가'}`}
            aria-haspopup="dialog" aria-expanded={open === key}
            onClick={() => setOpen(key)}
          >
            <span className="registration-detail-icon" data-field={key}>
              <RegistrationIcon name={icon} size={25} />
              {!value ? <span className="registration-detail-badge"><Plus size={11} /></span>
                : edited && <span className="registration-detail-badge is-edited"><Check size={11} /></span>}
            </span>
            <span className="w-full truncate px-0.5 text-[13px] font-medium">{value || label}</span>
          </button>
        ))}
      </div>
      {open === 'material' && (
        <AttributeSheet
          title="소재 선택" savedValues={savedValues} labels={fashionMaterialLabels} value={material} analyzed={analyzed.material}
          onSelect={(next) => setFashionAttributes({ ...fashionAttributes, material: next })}
          onClose={close}
        />
      )}
      {open === 'warmth' && (
        <AttributeSheet
          title="보온감 선택" savedValues={savedValues} labels={fashionWarmthLabels} value={warmth} analyzed={analyzed.warmth}
          onSelect={(next) => setFashionAttributes({ ...fashionAttributes, warmth: next })}
          onClose={close}
        />
      )}
      {(open === 'brand' || open === 'storage') && (
        <TextDetailSheet
          field={open} value={open === 'brand' ? brandName : storageLocation}
          onApply={open === 'brand' ? setBrandName : setStorageLocation} onClose={close}
        />
      )}
      {open === 'tags' && <TagSheet tags={tags} suggestions={suggestions} setTags={setTags} onClose={close} />}
    </section>
  )
}

interface SheetProps {
  onClose: () => void
}

interface AttributeProps<T extends FashionMaterial | FashionWarmth> extends SheetProps {
  title: string
  labels: Record<T, string>
  value: T
  savedValues: boolean
  analyzed: T
  onSelect: (next: T) => void
}

/** 현재 선택과 원래 추정값을 구분하고, 한 항목을 고르면 바로 등록 화면으로 돌아간다. */
function AttributeSheet<T extends FashionMaterial | FashionWarmth>({
  title, labels, value, analyzed, savedValues, onSelect, onClose,
}: AttributeProps<T>) {
  const choices = Object.keys(labels) as T[]
  return (
    <RegistrationSheet title={title} onClose={onClose}>
      {analyzed !== 'unknown' && (
        <p className="mb-3 text-[13px] text-muted">{savedValues ? '저장된 값' : '사진에서 추정한 값'} <strong className="ml-2">{labels[analyzed]}</strong></p>
      )}
      <div className={`grid gap-1.5 ${choices.length > 4 ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {choices.map((option) => (
          <button
            type="button" key={option} aria-pressed={option === value}
            className="relative flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl text-sm font-medium hover:bg-canvas aria-pressed:bg-brand-secondary-soft aria-pressed:font-bold aria-pressed:text-brand-secondary-ink"
            onClick={() => { onSelect(option); onClose() }}
          >
            <RegistrationIcon name={option} animated={option === value} playOnOpen={option === value} />
            {labels[option]}
            {option === value && (
              <span className="absolute top-1.5 right-1.5 grid size-4 place-items-center rounded-full bg-brand-secondary-ink text-white">
                <Check size={11} strokeWidth={3} />
              </span>
            )}
          </button>
        ))}
      </div>
    </RegistrationSheet>
  )
}

interface TextDetailProps extends SheetProps {
  field: 'brand' | 'storage'
  value: string
  onApply: (value: string) => void
}

/** 시트를 닫으면 입력을 버리고, 적용할 때만 부모 폼에 반영한다. 기존 브랜드를 고를 때도 같은 정규화를 거친다. */
function TextDetailSheet({ field, value, onApply, onClose }: TextDetailProps) {
  const [draft, setDraft] = useState(value)
  const isBrand = field === 'brand'
  const brands = useWardrobeBrandOptionsQuery(isBrand)
  const apply = (text: string) => {
    onApply(isBrand ? normalizeWardrobeBrand(text) : text.trim())
    onClose()
  }

  return (
    <RegistrationSheet
      title={isBrand ? '브랜드' : '보관 위치'} onClose={onClose}
      footer={<button type="button" onClick={() => apply(draft)} className="min-h-12 w-full rounded-xl bg-ink text-sm font-bold text-white">적용하기</button>}
    >
      {isBrand ? (
        <>
          <input
            aria-label="브랜드명" placeholder="브랜드 직접 입력" maxLength={50}
            value={draft} onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) apply(draft) }}
            className="h-12 w-full border-b border-line px-1 outline-none focus:border-accent"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {['', ...getWardrobeBrandOptions(brands.data ?? [], value)].map((brand) => (
              <button
                type="button" key={brand} onClick={() => apply(brand)}
                className="min-h-11 max-w-full rounded-full bg-canvas px-3 text-sm wrap-anywhere hover:bg-sage aria-pressed:bg-ink aria-pressed:text-white"
                aria-pressed={draft === brand}
              >
                {brand || '브랜드 없음'}
              </button>
            ))}
          </div>
          {brands.isPending && <p className="mt-3 text-xs text-muted">저장된 브랜드를 불러오는 중…</p>}
          {brands.isError && <p role="status" className="mt-3 text-xs text-muted">목록을 불러오지 못했어요. 브랜드를 직접 입력할 수 있어요.</p>}
        </>
      ) : (
        <WardrobeStorageLocationField value={draft} onChange={setDraft} />
      )}
    </RegistrationSheet>
  )
}

function TagSheet({ tags, suggestions, setTags, onClose }: Pick<RegistrationDetailsProps, 'tags' | 'suggestions' | 'setTags'> & SheetProps) {
  const [draft, setDraft] = useState(tags)
  return (
    <RegistrationSheet title="태그" onClose={onClose}>
      <WardrobeTagField
        value={draft} suggestions={suggestions} onChange={setDraft}
        onApply={(next) => { setTags(next); onClose() }}
      />
    </RegistrationSheet>
  )
}
