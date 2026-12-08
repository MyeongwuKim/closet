import { useEffect, useState } from 'react'
import { Bug, Code2, ExternalLink, Layers, Monitor, MonitorSmartphone, ShieldCheck, Smartphone } from 'lucide-react'
import { SettingsDetailLayout } from '../components/SettingsDetailLayout'
import './SettingsIdentity.css'
import {
  getNativeAppInfo,
  isNativeWebViewRuntime,
  openNativeExternalUrl,
  type NativeAppInfo,
} from '../../../native-bridge'

function getPlatformLabel(platform: string | undefined, isNative: boolean) {
  if (platform === 'ios') return 'iOS 앱'
  if (platform === 'android') return 'Android 앱'
  if (platform) return `${platform} 앱`
  return isNative ? '확인 불가' : 'Web'
}

function getOsLabel(appInfo: NativeAppInfo | null, isNative: boolean) {
  if (!appInfo) return isNative ? '확인 불가' : '브라우저 환경'
  const platform = appInfo.platform === 'ios' ? 'iOS' : 'Android'
  return `${platform} ${appInfo.osVersion}`
}

async function readNativeAppInfo() {
  const appInfo = await getNativeAppInfo()
  if (!appInfo) throw new Error('앱 정보를 확인할 수 없어요.')
  return appInfo
}

function getAppInfoErrorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : '앱 정보를 확인할 수 없어요.'
}

export function AppInfoPage() {
  const isNative = isNativeWebViewRuntime()
  const [appInfo, setAppInfo] = useState<NativeAppInfo | null>(null)
  const [isLoading, setIsLoading] = useState(isNative)
  const [error, setError] = useState<string | null>(null)
  const webBundleVersion =
    window.ClosetRuntimeConfig?.webBundleVersion ??
    (import.meta.env.DEV ? '개발 서버' : '웹 배포')

  useEffect(() => {
    if (!isNative) return

    let isActive = true
    void readNativeAppInfo()
      .then((nextAppInfo) => {
        if (isActive) setAppInfo(nextAppInfo)
      })
      .catch((loadError: unknown) => {
        if (isActive) setError(getAppInfoErrorMessage(loadError))
      })
      .finally(() => {
        if (isActive) setIsLoading(false)
      })

    return () => {
      isActive = false
    }
  }, [isNative])

  const reportIssue = async () => {
    setError(null)
    try {
      const issueBody = [
        '## 오류 내용',
        '',
        '<!-- 발생한 문제와 재현 방법을 적어주세요. -->',
        '',
        '## 실행 정보',
        '',
        ...runtimeRows.map(([label, value]) => `- ${label}: ${value}`),
      ].join('\n')
      const searchParams = new URLSearchParams({
        title: '[오류 신고] ',
        body: issueBody,
      })
      await openNativeExternalUrl(
        `https://github.com/MyeongwuKim/closet/issues/new?${searchParams}`,
      )
    } catch (reportError) {
      setError(
        reportError instanceof Error
          ? reportError.message
          : '오류 신고 화면을 열지 못했어요.',
      )
    }
  }

  /** iOS 광고 SDK의 개인정보 선택 화면을 다시 연다. 표시할 양식이 없는 지역에서는 설정을 바꾸지 않는다. */
  const openAdPrivacy = async () => {
    setError(null)
    try { await window.ClosetNative?.openAdPrivacyOptions?.() }
    catch { setError('광고 개인정보 설정을 열지 못했어요.') }
  }

  const runtimeRows = [
    ['실행 환경', getPlatformLabel(appInfo?.platform, isNative)],
    ['앱 버전', appInfo?.appVersion ?? (isNative ? '확인 불가' : '해당 없음')],
    ['빌드 번호', appInfo?.buildVersion ?? (isNative ? '확인 불가' : '해당 없음')],
    ['OS 버전', getOsLabel(appInfo, isNative)],
    ['웹 번들 버전', webBundleVersion],
  ]

  const runtimeIcons = [MonitorSmartphone, Smartphone, Layers, Monitor, Code2]

  return (
    <SettingsDetailLayout title="앱 정보" description="앱 버전과 실행 환경을 확인해요." entryTo="/settings/app-info" className="settings-detail-identity">
      <section className="settings-app-brand" aria-label="웨어룸">
        <div className="settings-app-wordmark font-editorial" aria-hidden="true">wearroom<span>.</span></div>
        <p>옷장 · 코디 · 착용 기록</p>
      </section>

      <section aria-labelledby="app-runtime-heading">
        <h2 id="app-runtime-heading" className="settings-detail-section-heading">실행 정보</h2>
        <dl className="settings-detail-group settings-app-runtime">
          {runtimeRows.map(([label, value], index) => {
            const Icon = runtimeIcons[index]
            return (
              <div className="settings-identity-data-row" key={label}>
                <dt><Icon size={18} strokeWidth={1.7} aria-hidden="true" />{label}</dt>
                <dd>{isLoading && label !== '웹 번들 버전' ? '확인 중…' : value}</dd>
              </div>
            )
          })}
        </dl>
      </section>

      <section aria-labelledby="app-help-heading">
        <h2 id="app-help-heading" className="settings-detail-section-heading">도움말</h2>
        <div className="settings-detail-group">
          {appInfo?.capabilities.includes('ad-privacy') && (
            <button type="button" onClick={() => void openAdPrivacy()} className="settings-identity-action">
              <span className="settings-identity-icon" aria-hidden="true"><ShieldCheck size={21} strokeWidth={1.7} /></span>
              <span className="settings-identity-copy">
                <span className="settings-detail-row-title">광고 개인정보 설정</span>
              </span>
              <ExternalLink className="settings-identity-chevron" size={17} strokeWidth={1.7} aria-hidden="true" />
            </button>
          )}
          <button type="button" onClick={() => void reportIssue()} disabled={isLoading} className="settings-identity-action">
            <span className="settings-identity-icon" aria-hidden="true"><Bug size={21} strokeWidth={1.7} /></span>
            <span className="settings-identity-copy">
              <span className="settings-detail-row-title">오류 신고하기</span>
              <span className="settings-detail-description">실행 정보를 첨부해 오류 상황을 알려주세요.</span>
            </span>
            <ExternalLink className="settings-identity-chevron" size={17} strokeWidth={1.7} aria-hidden="true" />
          </button>
        </div>
        {error && <p role="alert" className="settings-detail-message settings-detail-error">{error}</p>}
      </section>
    </SettingsDetailLayout>
  )
}
