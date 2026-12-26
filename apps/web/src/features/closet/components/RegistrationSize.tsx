import type { ClothingCategory } from '@closet/types'
import { ChevronRight, Pencil, Ruler } from 'lucide-react'
import { useRef, useState } from 'react'
import type { AnalyzedGarmentSizeRow } from '../api/analyzeGarmentSizeChart'
import {
  garmentSizeFromItem,
  getGarmentMeasurementFields,
  supportsGarmentSizing,
  type GarmentSizeFormValue,
} from '../utils/garmentSize'
import { GarmentSizeChartAnalyzer } from './GarmentSizeChartAnalyzer'
import { GarmentSizeInputs } from './GarmentSizeFields'
import { RegistrationSheet } from './RegistrationSheet'

interface RegistrationSizeProps {
  category: ClothingCategory | ''
  value: GarmentSizeFormValue
  onChange: (value: GarmentSizeFormValue) => void
}

/** 옷 등록 시 현재 종류에서 저장되는 표기와 실측만 요약한다. 종류가 바뀌면 이전 사이즈표는 버린다. */
export function RegistrationSize({ category, value, onChange }: RegistrationSizeProps) {
  if (!supportsGarmentSizing(category)) return null
  return <SizeSummary key={category} category={category} value={value} onChange={onChange} />
}

type SizeSummaryProps = RegistrationSizeProps & { category: ClothingCategory }

interface SizeChart {
  rows: AnalyzedGarmentSizeRow[]
  selected: number
}

function SizeSummary({ category, value, onChange }: SizeSummaryProps) {
  const [open, setOpen] = useState(false)
  // 같은 표기가 여러 행에 있을 수 있어 적용한 행의 위치도 표와 함께 보관한다.
  const [chart, setChart] = useState<SizeChart>({ rows: [], selected: -1 })
  const measurements = getGarmentMeasurementFields(category)
    .filter(({ key }) => value[key].trim())
    .map(({ key, label }) => `${label} ${value[key]}`)

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        className="flex min-h-14 w-full items-center gap-3 py-2 text-left"
        onClick={() => setOpen(true)}
      >
        <Ruler size={19} className="shrink-0 text-accent" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="shrink-0 text-base font-bold tracking-tight">사이즈 정보</span>
            <span className="ml-auto truncate text-sm font-semibold text-accent">
              {value.sizeLabel || (measurements.length ? '실측 수정' : '사이즈표 · 직접 입력')}
            </span>
          </span>
          {measurements.length > 0 && (
            <span className="mt-1 block truncate text-xs text-muted">
              {measurements.join(' · ')} cm
            </span>
          )}
        </span>
        <ChevronRight size={17} className="shrink-0 text-muted" aria-hidden="true" />
      </button>
      {open && (
        <SizeEditor
          category={category}
          value={value}
          initialChart={chart}
          onClose={() => setOpen(false)}
          onApply={(next, nextChart) => {
            setChart(nextChart)
            onChange(next)
            setOpen(false)
          }}
        />
      )}
    </>
  )
}

interface SizeEditorProps {
  category: ClothingCategory
  value: GarmentSizeFormValue
  initialChart: SizeChart
  onClose: () => void
  onApply: (value: GarmentSizeFormValue, chart: SizeChart) => void
}

/** 시트를 닫으면 편집값과 새 분석 결과를 버리고, 적용 버튼을 눌렀을 때만 등록 폼에 전달한다. */
function SizeEditor({ category, value, initialChart, onClose, onApply }: SizeEditorProps) {
  const [draft, setDraft] = useState(value)
  const [chart, setChart] = useState(initialChart.rows)
  const [selected, setSelected] = useState(initialChart.selected)
  const [editing, setEditing] = useState(() =>
    !!value.sizeLabel || getGarmentMeasurementFields(category).some(({ key }) => value[key]),
  )
  const inputs = useRef<HTMLDivElement>(null)

  // 다른 표기의 치수가 섞이지 않도록 선택한 행에서 확인된 값만 새로 채운다.
  function chooseRow(index: number) {
    setSelected(index)
    setDraft(garmentSizeFromItem(chart[index]))
    setEditing(true)
  }

  function replaceChart() {
    setChart([])
    setSelected(-1)
  }

  function apply() {
    const invalid = inputs.current?.querySelector<HTMLInputElement>('input:invalid')
    if (invalid) {
      invalid.reportValidity()
      return
    }
    onApply({ ...draft, sizeLabel: draft.sizeLabel.trim() }, { rows: chart, selected })
  }

  return (
    <RegistrationSheet
      title="사이즈 정보"
      onClose={onClose}
      footer={editing && (
        <button type="button" onClick={apply} className="min-h-12 w-full rounded-xl bg-ink px-4 py-3 text-sm font-bold break-words text-white">
          {selected < 0 ? '사이즈' : chart[selected].sizeLabel} 적용
        </button>
      )}
    >
      <div className="grid gap-4">
        {chart.length ? (
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">분석된 사이즈</h3>
              <button type="button" className="min-h-11 text-sm font-semibold text-accent" onClick={replaceChart}>
                다른 표 올리기
              </button>
            </div>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="분석된 사이즈">
              {chart.map((row, index) => (
                <button
                  key={`${index}-${row.sizeLabel}`}
                  type="button"
                  role="radio"
                  aria-checked={selected === index}
                  className="min-h-11 max-w-full min-w-11 rounded-xl border border-line px-3 text-sm font-bold wrap-anywhere whitespace-pre-wrap text-muted aria-checked:border-ink aria-checked:bg-ink aria-checked:text-white"
                  onClick={() => chooseRow(index)}
                >
                  {row.sizeLabel}
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs leading-5 text-muted">내 옷에 맞는 사이즈를 고르고 치수를 확인해 주세요.</p>
          </div>
        ) : (
          <GarmentSizeChartAnalyzer
            category={category}
            value={draft}
            onChange={setDraft}
            onRows={setChart}
          />
        )}
        {editing ? (
          <div ref={inputs}>
            <GarmentSizeInputs category={category} value={draft} onChange={(next) => {
              if (next.sizeLabel !== draft.sizeLabel) setSelected(-1)
              setDraft(next)
            }} />
          </div>
        ) : (
          <button type="button" onClick={() => setEditing(true)} className="flex min-h-12 items-center gap-3 rounded-xl bg-canvas px-4 py-3 text-sm font-semibold">
            <Pencil size={18} aria-hidden="true" /> 직접 입력하기
            <ChevronRight size={17} className="ml-auto" aria-hidden="true" />
          </button>
        )}
      </div>
    </RegistrationSheet>
  )
}
