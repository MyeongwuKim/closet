import { CloudSun, ExternalLink, ShieldCheck, Shirt, Thermometer } from 'lucide-react'
import { SettingsDetailLayout } from '../components/SettingsDetailLayout'
import { PermissionSettingRow, ToggleSettingRow } from '../components/SettingRow'
import { useWeatherLocationSettings } from '../hooks/useWeatherLocationSettings'
import { isPermissionGranted, permissionActionLabel, permissionStatusLabels } from '../utils/settingsPermissions'

/** 설정 → 날씨 및 위치에서 날씨 사용과 위치 권한·기록 범위를 확인한다. 알림 수신 동의와 별도로 기존 날씨 설정 키를 유지한다. */
export function WeatherLocationPage() {
  const weather = useWeatherLocationSettings()
  const { isNative, status, isLoading, isRequesting } = weather
  const granted = isPermissionGranted(status)

  return (
    <SettingsDetailLayout title="날씨 및 위치" description="날씨를 코디 추천과 착용 기록에 활용해요." className="settings-detail-environment"
      entryTo="/settings/weather-location" refreshing={isLoading} onRefresh={() => void weather.refresh()}>
      <section aria-label="날씨 사용">
        {isNative ? (
          <PermissionSettingRow title="위치 기반 날씨" icon={<CloudSun size={23} strokeWidth={1.7} />}
            description={granted ? '현재 지역의 날씨를 확인할 수 있어요.' : '현재 지역의 날씨에 위치 권한이 필요해요.'}
            status={isLoading ? '확인 중…' : `위치 권한 ${permissionStatusLabels[status]}`}
            granted={!isLoading && granted}
            actionLabel={permissionActionLabel('location', status, isRequesting)} disabled={isRequesting || isLoading}
            onActivate={() => void weather.changeNativePermission()} />
        ) : (
          <div className="settings-detail-web-weather">
            <ToggleSettingRow title="위치 기반 날씨" icon={<CloudSun size={23} strokeWidth={1.7} />} description={isLoading ? '위치 권한 확인 중…' : `위치 권한 ${permissionStatusLabels[status]}`}
              checked={weather.weatherEnabled} disabled={isRequesting || isLoading} onChange={(checked) => void weather.toggleWebWeather(checked)} compact />
          </div>
        )}
      </section>
      <section aria-labelledby="weather-usage-heading">
        <h2 id="weather-usage-heading" className="settings-detail-section-heading">날씨를 사용하는 곳</h2>
        <div className="settings-detail-group">
          <div className="settings-detail-feature-row">
            <span className="settings-detail-feature-icon" aria-hidden="true"><Shirt size={20} strokeWidth={1.7} /></span>
            <div className="settings-detail-feature-copy">
              <p className="settings-detail-row-title">코디 추천</p>
              <p className="settings-detail-description">현재 날씨에 어울리는 코디를 추천해요.</p>
            </div>
          </div>
          <div className="settings-detail-feature-row">
            <span className="settings-detail-feature-icon" aria-hidden="true"><Thermometer size={20} strokeWidth={1.7} /></span>
            <div className="settings-detail-feature-copy">
              <p className="settings-detail-row-title">착용 기록</p>
              <p className="settings-detail-description">날씨를 확인한 지역을 저장해, 착용한 날의 평균 기온을 남겨요.</p>
            </div>
          </div>
        </div>
      </section>
      <section aria-labelledby="weather-location-privacy-heading">
        <h2 id="weather-location-privacy-heading" className="settings-detail-section-heading">위치 정보</h2>
        <div className="settings-detail-group">
          <div className="settings-detail-feature-row">
            <span className="settings-detail-feature-icon" aria-hidden="true"><ShieldCheck size={20} strokeWidth={1.7} /></span>
            <div className="settings-detail-feature-copy">
              <p className="settings-detail-row-title">앱을 사용할 때만 확인해요</p>
              <p className="settings-detail-description">앱을 사용하지 않을 때 새 위치를 수집하지 않아요.</p>
            </div>
          </div>
          {isNative && <button type="button" onClick={() => void weather.openSettings()} className="settings-detail-settings-link settings-detail-location-link">
            기기 설정 열기<ExternalLink size={13} aria-hidden="true" />
          </button>}
        </div>
      </section>
      {weather.error && <p role="alert" className="settings-detail-message settings-detail-error settings-detail-feedback">{weather.error}</p>}
    </SettingsDetailLayout>
  )
}
