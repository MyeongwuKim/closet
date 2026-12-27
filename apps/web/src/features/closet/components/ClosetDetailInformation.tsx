import { useId, useState } from 'react'
import { ChevronDown, Copy, Ruler } from 'lucide-react'
import type { WardrobeItem } from '@closet/types'
import { useNavigate } from 'react-router-dom'
import { useUiStore } from '../../../stores/useUiStore'
import { colorHexToRgb, colorModeLabels } from '../utils/color'
import { fashionMaterialLabels, fashionWarmthLabels } from '../utils/fashionAttributes'
import { RegistrationIcon } from './RegistrationIcon'
import { WardrobeWearPreferenceControl } from './WardrobeWearPreferenceSheet'

/** 자주 확인하는 표기와 소재를 접힌 상태에서도 보여주고, 펼치면 실측과 색상 정보를 보여준다. */
export function ClosetDetailInformation({ item, onRecommend }: { item: WardrobeItem; onRecommend: () => void }) {
  const [open, setOpen] = useState(false)
  const contentId = useId()
  const navigate = useNavigate()
  const sizes = [
    ['표기 사이즈', item.sizeLabel], ['어깨너비', item.shoulderWidthCm],
    ['가슴 단면', item.chestWidthCm], ['소매 길이', item.sleeveLengthCm],
    ['허리 단면', item.waistWidthCm], ['엉덩이 단면', item.hipWidthCm], ['인심', item.inseamCm], ['허벅지 단면', item.thighWidthCm],
    ['밑위', item.riseCm], ['밑단 단면', item.hemWidthCm], ['총장', item.totalLengthCm],
  ].filter(([, value]) => value != null && value !== '')
  const material = item.fashionAttributes?.material
  const warmth = item.fashionAttributes?.warmth
  const summary = [item.sizeLabel, material && material !== 'unknown' && fashionMaterialLabels[material]].filter(Boolean).join(' · ')
  const registered = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long' }).format(new Date(item.createdAt))

  return (
    <section className="min-w-0 border-b border-line text-ink lg:col-start-2 lg:row-start-2 lg:row-span-2">
      <h2>
        <button type="button" aria-label="상세 정보" aria-expanded={open} aria-controls={contentId} onClick={() => setOpen(!open)} className="flex min-h-14 w-full items-center justify-between gap-3 text-left text-base font-semibold">
          <span className="shrink-0">상세 정보</span>
          <span className="ml-auto truncate text-sm font-medium text-muted">{!open && summary}</span>
          <ChevronDown size={20} className={`shrink-0 text-muted motion-safe:transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </h2>
      <div
        id={contentId}
        aria-hidden={!open}
        inert={!open}
        className={`grid transition-[grid-template-rows,opacity,visibility] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          open ? 'visible grid-rows-[1fr] opacity-100' : 'invisible grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="space-y-5 pb-5 text-sm">
            <dl className="grid grid-cols-2 gap-x-3 gap-y-4 empty:hidden">
              {item.storageLocation && (
                <div className="col-span-2 flex items-center gap-2 rounded-xl bg-surface px-3 py-2.5">
                  <dt className="flex shrink-0 items-center gap-2 text-muted">
                    <RegistrationIcon name="storage" size={19} animated={false} /> 보관 위치
                  </dt>
                  <dd className="ml-auto text-right font-semibold wrap-anywhere">{item.storageLocation}</dd>
                </div>
              )}
              {material && material !== 'unknown' && (
                <div>
                  <dt className="text-xs text-muted">소재·원단</dt>
                  <dd className="mt-1 flex items-center gap-2 font-semibold"><RegistrationIcon name={material} size={20} animated={false} />{fashionMaterialLabels[material]}</dd>
                </div>
              )}
              {warmth && warmth !== 'unknown' && (
                <div>
                  <dt className="text-xs text-muted">보온감</dt>
                  <dd className="mt-1 flex items-center gap-2 font-semibold"><RegistrationIcon name={warmth} size={20} animated={false} />{fashionWarmthLabels[warmth]}</dd>
                </div>
              )}
            </dl>
            {sizes.length > 0 && <div className="border-t border-line pt-4">
              <h3 className="mb-3 flex items-center gap-2 font-semibold"><Ruler size={17} /> 사이즈 정보</h3>
              <dl className="grid grid-cols-2 gap-x-5 gap-y-3">
                {sizes.map(([label, value]) => <div key={label} className="min-w-0">
                  <dt className="text-xs text-muted">{label}</dt><dd className="mt-0.5 font-semibold tabular-nums wrap-anywhere">{value}{label !== '표기 사이즈' && ' cm'}</dd>
                </div>)}
              </dl>
            </div>}
            <DetailColor key={item.id} item={item} />
            {!item.wearAvoidanceReason && <WardrobeWearPreferenceControl item={item} onRecommend={onRecommend} />}
            {item.tags.length > 0 && <div className="border-t border-line pt-4">
              <h3 className="font-semibold">태그</h3>
              <div className="flex flex-wrap gap-x-3" aria-label="태그">
                {item.tags.map((tag) => <button type="button" key={tag} className="min-h-11 max-w-full break-words text-accent hover:underline" onClick={() => navigate(`/closet?tag=${encodeURIComponent(tag)}`)}>#{tag}</button>)}
              </div>
            </div>}
            <p className="text-xs text-muted">등록일 · {registered}</p>
          </div>
        </div>
      </div>
    </section>
  )
}

/** 색상명과 견본을 함께 표시하고 유효한 HEX가 있을 때만 복사와 RGB 조회를 제공한다. */
function DetailColor({ item }: { item: WardrobeItem }) {
  const [expanded, setExpanded] = useState(false)
  const rgbId = useId()
  const pushToast = useUiStore((state) => state.pushToast)
  const rgb = colorHexToRgb(item.colorHex ?? '')
  const hex = rgb ? '#' + item.colorHex.trim().replace(/^#/, '').toUpperCase() : null
  const name = item.colorDetailName || item.colorName
  const summary = [
    item.colorName !== name && item.colorName,
    item.colorMode ? colorModeLabels[item.colorMode] : '미분류',
  ].filter(Boolean).join(' · ')

  if (!name && !hex) return null

  async function copyHex() {
    if (!hex) return
    try {
      await navigator.clipboard.writeText(hex)
      pushToast('색상 코드를 복사했어요.', 'success')
    } catch {
      pushToast('색상 코드를 복사할 수 없어요.', 'error')
    }
  }

  return (
    <div className="border-t border-line pt-4">
      <h3 className="mb-3 font-semibold">색상 정보</h3>
      <div className="flex items-center gap-3">
        {hex && <span aria-hidden="true" className="size-18 shrink-0 rounded-full border border-line bg-clip-content p-0.5" style={{ backgroundColor: hex }} />}
        <div className="min-w-0 flex-1 wrap-anywhere">
          {name && <p className="text-base font-semibold">{name}</p>}
          <p className="text-sm text-muted">{summary}</p>
          {hex ? (
            <button type="button" aria-label={hex + ' 복사'} onClick={copyHex} className="-my-2 flex min-h-11 items-center gap-2 pr-2 font-semibold tabular-nums">
              {hex}<Copy size={16} aria-hidden="true" />
            </button>
          ) : (
            <dl className="mt-1 flex flex-wrap gap-x-4 text-sm text-muted">
              <div className="flex gap-1"><dt>HEX</dt><dd>미등록</dd></div>
              <div className="flex gap-1"><dt>RGB</dt><dd>미등록</dd></div>
            </dl>
          )}
        </div>
        {rgb && (
          <button type="button" aria-label="RGB 값" aria-expanded={expanded} aria-controls={rgbId} onClick={() => setExpanded(!expanded)} className="grid size-11 shrink-0 place-items-center">
            <ChevronDown size={20} className={`motion-safe:transition-transform ${expanded ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>
      {rgb && (
        <div id={rgbId} aria-hidden={!expanded} className={`grid motion-safe:transition-[grid-template-rows,opacity] duration-200 ${expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
          <div className="min-h-0 overflow-hidden">
            <p className="pt-3 pl-21 font-medium tabular-nums"><span className="mr-2 text-muted">RGB</span>{rgb.join(', ')}</p>
          </div>
        </div>
      )}
    </div>
  )
}
