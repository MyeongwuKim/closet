import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { WardrobeItem } from '@closet/types'
import { useNavigate } from 'react-router-dom'
import { colorHexToRgb, colorModeLabels } from '../utils/color'
import { fashionMaterialLabels, fashionWarmthLabels } from '../utils/fashionAttributes'
import { WardrobeWearPreferenceControl } from './WardrobeWearPreferenceSheet'

/** 기본 정보에 포함되지 않은 등록 정보는 화면 내에서 접고 펼친다. */
export function ClosetDetailInformation({ item, onRecommend }: { item: WardrobeItem; onRecommend: () => void }) {
  const [open, setOpen] = useState(false)
  const contentId = useId()
  const navigate = useNavigate()
  const colorRgb = colorHexToRgb(item.colorHex)
  const sizes = [
    ['표기 사이즈', item.sizeLabel], ['어깨너비', item.shoulderWidthCm],
    ['가슴 단면', item.chestWidthCm], ['소매 길이', item.sleeveLengthCm],
    ['허리 단면', item.waistWidthCm], ['허벅지 단면', item.thighWidthCm],
    ['밑위', item.riseCm], ['밑단 단면', item.hemWidthCm], ['총장', item.totalLengthCm],
  ].filter(([, value]) => value != null && value !== '')
  const general = [
    ...(item.storageLocation ? [['보관 위치', item.storageLocation]] : []),
    ['등록일', new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(item.createdAt))],
    ['소재·원단', item.fashionAttributes ? fashionMaterialLabels[item.fashionAttributes.material] : '미분류'],
    ['따뜻한 정도', item.fashionAttributes ? fashionWarmthLabels[item.fashionAttributes.warmth] : '미분류'],
  ]
  const colors = [
    ['색상값', colorRgb ? item.colorHex?.toUpperCase() : '미등록'],
    ['RGB', colorRgb?.join(', ') ?? '미등록'],
    ['넓은 분류', item.colorName],
    ['색상 구성', item.colorMode ? colorModeLabels[item.colorMode] : '미분류'],
  ]

  return (
    <section className="min-w-0 border-y border-line text-ink lg:col-start-2 lg:row-start-2 lg:row-span-2">
      <h2>
        <button type="button" aria-expanded={open} aria-controls={contentId} onClick={() => setOpen(!open)} className="flex min-h-14 w-full items-center justify-between gap-3 text-left text-base font-semibold">
          상세 정보 <ChevronDown size={20} className={`shrink-0 text-muted motion-safe:transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </h2>
      <div id={contentId} hidden={!open} className="space-y-5 pb-5 text-sm">
        <dl className="space-y-3">
          {general.map(([label, value]) => <div key={label} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-3">
            <dt className="text-muted">{label}</dt><dd className="break-words font-medium">{value}</dd>
          </div>)}
        </dl>
        {sizes.length > 0 && <div className="border-t border-line pt-4">
          <h3 className="mb-3 font-semibold">사이즈 정보</h3>
          <dl className="space-y-3">
            {sizes.map(([label, value]) => <div key={label} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-3">
              <dt className="text-muted">{label}</dt><dd className="break-words font-medium">{value}{label !== '표기 사이즈' && ' cm'}</dd>
            </div>)}
          </dl>
        </div>}
        {(item.colorName || item.colorDetailName || colorRgb) && <div className="border-t border-line pt-4">
          <h3 className="mb-3 font-semibold">색상 정보</h3>
          <div className="mb-3 flex items-center gap-2 font-medium"><span aria-hidden="true" className="size-4 shrink-0 rounded-full border border-line" style={{ backgroundColor: item.colorHex || 'transparent' }} />{item.colorDetailName ?? item.colorName}</div>
          <dl className="space-y-3">
            {colors.map(([label, value]) => <div key={label} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-3">
              <dt className="text-muted">{label}</dt><dd className="break-words font-medium">{value}</dd>
            </div>)}
          </dl>
        </div>}
        {!item.wearAvoidanceReason && <WardrobeWearPreferenceControl item={item} onRecommend={onRecommend} />}
        {item.tags.length > 0 && <div className="border-t border-line pt-4">
          <h3 className="font-semibold">태그</h3>
          <div className="flex flex-wrap gap-x-3" aria-label="태그">
            {item.tags.map((tag) => <button type="button" key={tag} className="min-h-11 max-w-full break-words text-accent hover:underline" onClick={() => navigate(`/closet?tag=${encodeURIComponent(tag)}`)}>#{tag}</button>)}
          </div>
        </div>}
      </div>
    </section>
  )
}
