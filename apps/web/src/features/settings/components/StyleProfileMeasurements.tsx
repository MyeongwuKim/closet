import { ChevronDown } from 'lucide-react'
import { detailedBodyFields, type BodyMeasurements, type DetailedBodyKey } from '../utils/styleProfileFields'
import { StyleProfileMeasurementGuide } from './StyleProfileVisuals'

/** 각 선택 치수에 고정된 측정 위치 그림을 제공한다. 접힌 상태에서도 값을 유지하고 숫자 유효성 검사 실패 시 입력을 펼친다. */
export function StyleProfileMeasurements({ measurements, onChange }: {
  measurements: BodyMeasurements
  onChange: (key: DetailedBodyKey, value: string) => void
}) {
  const filled = Object.values(measurements).filter(Boolean).length
  return <details className="style-profile-measurements group" onInvalidCapture={event => { event.currentTarget.open = true }}>
    <summary className="style-profile-measurements-summary">
      <span className="min-w-0 flex-1">
        <strong>상세 신체 치수 <small>선택</small></strong>
        <span>{filled ? `${filled}개 치수 입력됨` : '필요할 때 입력해도 괜찮아요.'}</span>
      </span>
      <ChevronDown size={18} className="shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
    </summary>
    <p className="style-profile-measure-instruction">그림에 표시된 위치를 참고해 입력하세요. 모르는 항목은 비워두어도 괜찮아요.</p>
    <div className="style-profile-measure-fields">
      {detailedBodyFields.map((field, index) => <div className="style-profile-measure-field" key={field.key}>
        <span className="style-profile-measure-illustration"><StyleProfileMeasurementGuide measurement={field.key} /></span>
        <div className="style-profile-measure-copy">
          <label htmlFor={`style-profile-${field.key}`} className="style-profile-field-label">{field.label}</label>
          <small id={`style-profile-${field.key}-description`}>{field.description}</small>
        </div>
        <span className="style-profile-number-field">
          <input id={`style-profile-${field.key}`} type="number" inputMode="decimal" min={field.min} max={field.max} step="0.1"
            enterKeyHint={index === detailedBodyFields.length - 1 ? 'done' : 'next'}
            value={measurements[field.key]} onChange={event => onChange(field.key, event.target.value)}
            placeholder={`예: ${field.placeholder}`} aria-describedby={`style-profile-${field.key}-description`} />
          <span aria-hidden="true">cm</span>
        </span>
      </div>)}
    </div>
    <p className="style-profile-measure-footnote">그림은 치수 위치를 안내하기 위한 예시예요.</p>
  </details>
}
