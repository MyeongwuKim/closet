import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Bug, Code2, ExternalLink, ShieldCheck, Smartphone } from 'lucide-react'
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

  const appVersion = appInfo?.appVersion ?? (isNative ? '확인 불가' : '해당 없음')
  const details = [
    ['실행 환경', getPlatformLabel(appInfo?.platform, isNative)],
    ['빌드 번호', appInfo?.buildVersion ?? (isNative ? '확인 불가' : '해당 없음')],
    ['OS 버전', getOsLabel(appInfo, isNative)],
  ]
  const detailDialog = useRef<HTMLDialogElement>(null)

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
        ...details.map(([label, value]) => `- ${label}: ${value}`),
        `- 앱 버전: ${appVersion}`,
        `- 웹 번들 버전: ${webBundleVersion}`,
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

  return (
    <SettingsDetailLayout title="앱 정보" description={isNative ? '앱과 웹 버전을 확인할 수 있어요.' : '웹 버전을 확인할 수 있어요.'} entryTo="/settings/app-info" className="settings-detail-identity">
      <section className="settings-app-brand" aria-label="웨어룸">
        <div className="settings-app-wordmark font-editorial" aria-hidden="true">wearroom<span>.</span></div>
        <p>옷장 · 코디 · 착용 기록</p>
      </section>

      <section aria-labelledby="app-runtime-heading">
        <h2 id="app-runtime-heading" className="settings-detail-section-heading">버전 정보</h2>
        <div className="settings-detail-group settings-app-runtime">
          {isNative && <VersionRow label="앱 버전" value={isLoading ? '확인 중…' : appVersion}
            onOpen={() => detailDialog.current?.showModal()} />}
          <VersionRow label="웹 버전" value={webBundleVersion} onOpen={() => detailDialog.current?.showModal()} />
        </div>
      </section>

      <dialog ref={detailDialog} aria-labelledby="app-details-title" className="settings-app-details"
        onKeyDown={event => event.stopPropagation()}
        onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close() }}>
        <div className="settings-app-details-panel">
          <h2 id="app-details-title" className="mb-4 text-lg font-bold">상세 정보</h2>
          <dl className="settings-detail-group">
            {details.filter(([label]) => isNative || label !== '빌드 번호').map(([label, value]) => (
              <div key={label} className="settings-identity-data-row">
                <dt>{label}</dt>
                <dd>{isLoading ? '확인 중…' : value}</dd>
              </div>
            ))}
          </dl>
          <button type="button" className="mt-5 min-h-12 w-full rounded-xl bg-ink font-semibold text-surface"
            onClick={() => detailDialog.current?.close()}>확인</button>
        </div>
      </dialog>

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
              <span className="settings-detail-description">GitHub에 공개돼요. 개인정보는 빼 주세요.</span>
            </span>
            <ExternalLink className="settings-identity-chevron" size={17} strokeWidth={1.7} aria-hidden="true" />
          </button>
        </div>
        {error && <p role="alert" className="settings-detail-message settings-detail-error">{error}</p>}
      </section>
    </SettingsDetailLayout>
  )
}

/** 짧은 탭과 스크롤은 무시하고 키보드·보조기기의 클릭은 바로 연다. */
function VersionRow({ label, value, onOpen }: { label: string; value: string; onOpen: () => void }) {
  const Icon = label === '앱 버전' ? Smartphone : Code2
  const press = useRef<{ x: number; y: number; timer: number } | null>(null)
  const cancel = () => {
    if (press.current) window.clearTimeout(press.current.timer)
    press.current = null
  }
  useEffect(() => {
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('blur', cancel)
      cancel()
    }
  }, [])

  function start(event: PointerEvent<HTMLButtonElement>) {
    cancel()
    if (!event.isPrimary || event.button !== 0) return
    const button = event.currentTarget
    button.setPointerCapture(event.pointerId)
    const timer = window.setTimeout(() => {
      press.current = null
      button.focus({ preventScroll: true })
      onOpen()
    }, 520)
    press.current = { x: event.clientX, y: event.clientY, timer }
  }

  return (
    <button type="button" className="settings-identity-data-row settings-app-version" aria-haspopup="dialog"
      aria-description="길게 누르면 상세 정보가 열려요."
      onPointerDown={start} onPointerUp={cancel} onPointerCancel={cancel} onLostPointerCapture={cancel}
      onPointerMove={event => {
        const point = press.current
        if (point && Math.hypot(event.clientX - point.x, event.clientY - point.y) > 10) cancel()
      }}
      onContextMenu={event => event.preventDefault()}
      onClick={event => { if (event.detail === 0) onOpen() }}>
      <span><Icon size={18} strokeWidth={1.7} aria-hidden="true" />{label}</span>
      <strong>{value}</strong>
    </button>
  )
}
