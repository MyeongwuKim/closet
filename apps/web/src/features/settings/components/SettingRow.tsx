import { useId, type ReactNode } from 'react'
import { CheckCircle2, ChevronRight } from 'lucide-react'
import { ToggleSwitch } from '../../../components/ToggleSwitch'

interface PermissionSettingRowProps {
  title: string
  description: string
  status: string
  icon: ReactNode
  granted?: boolean
  actionLabel?: string
  disabled?: boolean
  onActivate?: () => void
}

/** 권한 상태와 변경 경로를 한 행에 표시한다. onActivate가 있을 때만 행 전체를 권한 요청·기기 설정 이동 버튼으로 만든다. */
export function PermissionSettingRow({
  title,
  description,
  status,
  icon,
  granted,
  actionLabel,
  disabled,
  onActivate,
}: PermissionSettingRowProps) {
  const rowId = useId()
  const content = (
    <>
      <span className="settings-detail-feature-icon" aria-hidden="true">{icon}</span>
      <span className="settings-detail-feature-copy">
        <span className="settings-detail-row-title">{title}</span>
        <span id={`${rowId}-status`} className="settings-detail-permission-status" data-granted={granted || undefined}>
          {granted && <CheckCircle2 size={14} aria-hidden="true" />}{status}
        </span>
        <span id={`${rowId}-description`} className="settings-detail-description">{description}</span>
        {actionLabel && <span className="settings-detail-row-action">{actionLabel}</span>}
      </span>
      {onActivate && <ChevronRight className="settings-detail-feature-chevron" size={18} aria-hidden="true" />}
    </>
  )

  return onActivate ? (
    <button
      type="button"
      className="settings-detail-permission-card settings-detail-permission-row"
      aria-label={`${title} ${actionLabel}`}
      aria-describedby={`${rowId}-status ${rowId}-description`}
      onClick={onActivate}
      disabled={disabled}
    >
      {content}
    </button>
  ) : <div className="settings-detail-permission-card">{content}</div>
}

interface ToggleSettingRowProps {
  title: string
  description: string
  checked: boolean
  disabled: boolean
  onChange: (checked: boolean) => void
  loading?: boolean
  compact?: boolean
  icon?: ReactNode
  children?: ReactNode
}

/** 화면에서 바로 변경할 수 있는 이용 설정만 스위치로 표시한다. 보충 설명과 재시도는 같은 행 아래에 배치한다. */
export function ToggleSettingRow({
  title,
  description,
  checked,
  disabled,
  onChange,
  loading,
  compact = false,
  icon,
  children,
}: ToggleSettingRowProps) {
  return (
    <div className="settings-detail-row">
      <div className="settings-detail-row-heading">
        {icon && <span className="settings-detail-feature-icon" aria-hidden="true">{icon}</span>}
        <div className="settings-detail-row-copy">
          <p className="settings-detail-row-title">{title}</p>
          {compact && <p className="settings-detail-description">{description}</p>}
        </div>
        {loading ? (
          <span role="status" className="settings-detail-loading">불러오는 중…</span>
        ) : (
          <ToggleSwitch
            checked={checked}
            disabled={disabled}
            ariaLabel={title}
            onChange={onChange}
          />
        )}
      </div>
      {!compact && <p className="settings-detail-description">{description}</p>}
      {children}
    </div>
  )
}
