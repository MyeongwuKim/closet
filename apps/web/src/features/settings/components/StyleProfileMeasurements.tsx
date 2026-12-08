import { ChevronDown } from 'lucide-react'
import { detailedBodyFields, type BodyMeasurements, type DetailedBodyKey } from '../utils/styleProfileFields'

/** 선택 치수는 접힌 상태에서도 폼 값을 보존하며, 브라우저 숫자 유효성 검사 실패 시 해당 입력을 펼친다. */
export function StyleProfileMeasurements({ measurements, onChange, onOpenChange, onActiveMeasurement }: {
  onOpenChange: (open: boolean) => void
  onActiveMeasurement: (key: DetailedBodyKey | null) => void
  measurements: BodyMeasurements
  onChange: (key: DetailedBodyKey, value: string) => void
}) {
  const filled = Object.values(measurements).filter(Boolean).length
  return <details className="style-profile-measurements group" onToggle={event => {
    onOpenChange(event.currentTarget.open)
    if (!event.currentTarget.open) onActiveMeasurement(null)
  }} onInvalidCapture={event => { event.currentTarget.open = true }}>
    <summary className="style-profile-measurements-summary">
      <span className="min-w-0 flex-1">
        <strong>상세 신체 치수 <small>선택</small></strong>
        <span>{filled ? `${filled}개 치수 입력됨` : '필요할 때 입력해도 괜찮아요.'}</span>
      </span>
      <ChevronDown size={18} className="shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
    </summary>
    <p className="style-profile-measure-instruction">입력란을 선택하면 미리보기에서 해당 부위가 강조돼요. 모르는 항목은 비워두세요.</p>
    <div className="style-profile-measure-fields">
      {detailedBodyFields.map(field => <label className="style-profile-measure-field" key={field.key}>
        <span className="style-profile-field-label">{field.label}</span>
        <span className="style-profile-number-field">
          <input type="number" inputMode="decimal" min={field.min} max={field.max} step="0.1"
            value={measurements[field.key]} onFocus={() => onActiveMeasurement(field.key)} onBlur={() => onActiveMeasurement(null)} onChange={event => onChange(field.key, event.target.value)}
            placeholder={`예: ${field.placeholder}`} aria-describedby={`style-profile-${field.key}-description`} />
          <span aria-hidden="true">cm</span>
        </span>
        <small id={`style-profile-${field.key}-description`}>{field.description}</small>
      </label>)}
    </div>
  </details>
}
