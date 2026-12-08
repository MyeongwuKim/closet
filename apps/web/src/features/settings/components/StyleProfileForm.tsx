import { useState } from 'react'
import { SegmentedControl } from '../../../components/SegmentedControl'
import { useUiStore } from '../../../stores/useUiStore'
import { useUpdateStyleProfileMutation, ViewerSessionChangedError } from '../api/profileQueries'
import { useStyleProfileLeaveGuard } from '../hooks/useStyleProfileLeaveGuard'
import type { StyleProfile } from '../stores/useStyleProfileStore'
import { bodyBuildOptions, detailedBodyFields, genderOptions, type BodyMeasurements, type DetailedBodyKey } from '../utils/styleProfileFields'
import { SettingsSaveFooter } from './SettingsSaveFooter'
import { StyleProfileFitSelector } from './StyleProfileFitSelector'
import { StyleProfileLeaveDialog } from './StyleProfileLeaveDialog'
import { StyleProfileMeasurements } from './StyleProfileMeasurements'
import { StyleProfilePreview } from './StyleProfileVisuals'
import './StyleProfile.css'

function measurementValue(value: string) {
  return value === '' ? null : Number(value)
}

interface StyleProfileFormProps {
  initialProfile: StyleProfile
}

/** 필수 성별·체형과 선택 치수를 구분한다. 접힌 치수도 유지해 저장하고, 유효하지 않은 치수는 펼쳐서 고치게 한다. */
export function StyleProfileForm({ initialProfile }: StyleProfileFormProps) {
  const pushToast = useUiStore((state) => state.pushToast)
  const updateStyleProfile = useUpdateStyleProfileMutation()
  const [gender, setGender] = useState(initialProfile.gender)
  const [bodyBuild, setBodyBuild] = useState(initialProfile.bodyBuild)
  const [heightCm, setHeightCm] = useState(initialProfile.heightCm)
  const [weightKg, setWeightKg] = useState(initialProfile.weightKg)
  const [bodyMeasurements, setBodyMeasurements] = useState<BodyMeasurements>({
    chestCircumferenceCm: initialProfile.chestCircumferenceCm,
    waistCircumferenceCm: initialProfile.waistCircumferenceCm,
    hipCircumferenceCm: initialProfile.hipCircumferenceCm,
    thighCircumferenceCm: initialProfile.thighCircumferenceCm,
    shoulderWidthCm: initialProfile.shoulderWidthCm,
    inseamCm: initialProfile.inseamCm,
  })
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [activeMeasurement, setActiveMeasurement] = useState<DetailedBodyKey | null>(null)
  const [preferredFit, setPreferredFit] = useState(
    initialProfile.preferredFit,
  )
  const profileDraft: StyleProfile = { ...initialProfile, gender, bodyBuild, heightCm, weightKg, ...bodyMeasurements, preferredFit }
  const [savedProfile, setSavedProfile] = useState(initialProfile)
  const hasChanges = gender !== savedProfile.gender
    || bodyBuild !== savedProfile.bodyBuild
    || preferredFit !== savedProfile.preferredFit
    || measurementValue(heightCm) !== measurementValue(savedProfile.heightCm)
    || measurementValue(weightKg) !== measurementValue(savedProfile.weightKg)
    || detailedBodyFields.some(({ key }) => measurementValue(bodyMeasurements[key]) !== measurementValue(savedProfile[key]))

  const blocker = useStyleProfileLeaveGuard(hasChanges, updateStyleProfile.isPending)

  const saveProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!hasChanges || updateStyleProfile.isPending) return

    if (!gender) {
      pushToast('성별을 선택해주세요.', 'error')
      return
    }

    if (!bodyBuild) {
      pushToast('체형을 선택해주세요.', 'error')
      return
    }

    const height = Number(heightCm)
    const weight = Number(weightKg)

    if (heightCm && (height < 100 || height > 250)) {
      pushToast('키는 100cm에서 250cm 사이로 입력해주세요.', 'error')
      return
    }

    if (weightKg && (weight < 30 || weight > 250)) {
      pushToast('몸무게는 30kg에서 250kg 사이로 입력해주세요.', 'error')
      return
    }

    for (const field of detailedBodyFields) {
      const rawValue = bodyMeasurements[field.key]
      const value = Number(rawValue)
      if (rawValue && (value < field.min || value > field.max)) {
        pushToast(
          `${field.label}는 ${field.min}cm에서 ${field.max}cm 사이로 입력해주세요.`,
          'error',
        )
        return
      }
    }

    const detailedBodyInput = Object.fromEntries(
      detailedBodyFields.map((field) => [
        field.key,
        bodyMeasurements[field.key]
          ? Number(bodyMeasurements[field.key])
          : null,
      ]),
    ) as Record<DetailedBodyKey, number | null>

    try {
      await updateStyleProfile.mutateAsync({
        gender,
        bodyBuild,
        heightCm: heightCm ? height : null,
        weightKg: weightKg ? weight : null,
        ...detailedBodyInput,
        preferredFit,
        preferredStyles: [],
      })
      setSavedProfile(profileDraft)
      pushToast('AI 룩북 프로필을 저장했어요.', 'success')
    } catch (error) {
      if (error instanceof ViewerSessionChangedError) return
      pushToast(
        error instanceof Error
          ? error.message
          : 'AI 룩북 프로필을 저장하지 못했어요.',
        'error',
      )
    }
  }

  return <>
    <form onSubmit={saveProfile} className="style-profile-form" inert={blocker.state === 'blocked'}>
      <div className="style-profile-body">
        <div className="style-profile-preview-dock">
          <StyleProfilePreview gender={gender} bodyBuild={bodyBuild} heightCm={heightCm} weightKg={weightKg} measurements={bodyMeasurements}
            compact={detailsOpen || scrolled} activeMeasurement={activeMeasurement} />
        </div>
        <div className="style-profile-scroll" onScroll={event => setScrolled(event.currentTarget.scrollTop > 12)}>
          <div className="style-profile-content">

            <fieldset className="style-profile-basics">
              <legend>기본 정보</legend>
              <div className="style-profile-field">
                <p className="style-profile-field-label">성별 <small>필수</small></p>
                <SegmentedControl ariaLabel="성별" className="style-profile-segmented" value={gender} options={genderOptions} onChange={setGender} />
              </div>
              <div className="style-profile-field">
                <p className="style-profile-field-label">체형 <small>필수</small></p>
                <SegmentedControl ariaLabel="체형" className="style-profile-segmented" value={bodyBuild} options={bodyBuildOptions} onChange={setBodyBuild} />
              </div>
              <div className="style-profile-basic-measurements">
                <label className="style-profile-field">
                  <span className="style-profile-field-label">키 <small>선택</small></span>
                  <span className="style-profile-number-field">
                    <input type="number" inputMode="decimal" min="100" max="250" step="0.1" value={heightCm}
                      onChange={event => setHeightCm(event.target.value)} placeholder="예: 170" />
                    <span aria-hidden="true">cm</span>
                  </span>
                </label>
                <label className="style-profile-field">
                  <span className="style-profile-field-label">몸무게 <small>선택</small></span>
                  <span className="style-profile-number-field">
                    <input type="number" inputMode="decimal" min="30" max="250" step="0.1" value={weightKg}
                      onChange={event => setWeightKg(event.target.value)} placeholder="예: 60" />
                    <span aria-hidden="true">kg</span>
                  </span>
                </label>
              </div>
            </fieldset>

            <StyleProfileMeasurements measurements={bodyMeasurements} onOpenChange={setDetailsOpen} onActiveMeasurement={setActiveMeasurement}
              onChange={(key, value) => setBodyMeasurements(current => ({ ...current, [key]: value }))} />
            <StyleProfileFitSelector value={preferredFit} onChange={setPreferredFit} />
          </div>
        </div>
      </div>
      <SettingsSaveFooter label="프로필 저장" note="AI 룩북 생성에만 참고하며 실제 착용감과 다를 수 있어요."
        isPending={updateStyleProfile.isPending} disabled={!hasChanges} />
    </form>
    {blocker.state === 'blocked' && <StyleProfileLeaveDialog onCancel={blocker.reset} onConfirm={blocker.proceed} />}
  </>
}
