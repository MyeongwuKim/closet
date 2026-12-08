import type { PreferredFit } from '../stores/useStyleProfileStore'
import { fitOptions } from '../utils/styleProfileFields'
import { FitIllustration } from './StyleProfileVisuals'

/** 실제 옷 사진과 실측이 우선 적용될 때의 보조 선호 핏을 선택한다. */
export function StyleProfileFitSelector({ value, onChange }: { value: PreferredFit; onChange: (value: PreferredFit) => void }) {
  return <fieldset className="style-profile-fit">
    <legend>룩북에서 참고할 핏 <small>선택</small></legend>
    <p>옷 사진·실측으로 핏을 알기 어려울 때만 참고해요.</p>
    <div className="style-profile-fit-grid">
      {fitOptions.map(option => <button type="button" key={option.value}
        aria-pressed={value === option.value} onClick={() => onChange(option.value)} className="style-profile-fit-option">
        <FitIllustration fit={option.value} />
        <strong>{option.label}</strong>
        <span>{option.description}</span>
      </button>)}
    </div>
  </fieldset>
}
