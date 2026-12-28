import { BarChart3, Bell, ChevronRight, CloudSun, Info, Shirt, Sparkles, UserRound, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { usePreviewCreditDialogStore } from '../../lookbook/stores/usePreviewCreditDialogStore'
import { useMeQuery } from '../api/profileQueries'
import { useSettingsDrawerNavigation } from '../hooks/useSettingsDrawerNavigation'
import './SettingsDrawerList.css'

interface SettingsMenuItem {
  path: string
  title: string
  icon: LucideIcon
}

const menuGroups: Array<{ kind: 'wardrobe' | 'environment' | 'account'; title: string; items: SettingsMenuItem[] }> = [
  {
    title: '옷장 및 AI',
    kind: 'wardrobe',
    items: [
      { path: '/settings/statistics', title: '옷장 통계', icon: BarChart3 },
    ],
  },
  {
    title: '알림 및 환경',
    kind: 'environment',
    items: [
      { path: '/settings/notifications', title: '푸시 알림', icon: Bell },
      { path: '/settings/weather-location', title: '날씨 및 위치', icon: CloudSun },
    ],
  },
  {
    title: '계정 및 앱',
    kind: 'account',
    items: [
      { path: '/settings/account', title: '계정 관리', icon: UserRound },
      { path: '/settings/app-info', title: '앱 정보', icon: Info },
    ],
  },
]

/** 사용권 안내는 선택할 때만 조회하고 설정 화면을 벗어나지 않는다. */
function CreditMenuRow() {
  const me = useMeQuery()
  const ask = usePreviewCreditDialogStore(state => state.ask)
  return (
    <button type="button" className="settings-menu-row w-full text-left" disabled={!me.data}
      onClick={() => { if (me.data) void ask(me.data.id, 'info') }}>
      <Sparkles className="settings-menu-icon" size={20} strokeWidth={1.6} aria-hidden="true" />
      <span>AI 사용권</span>
      <span className="ml-auto text-xs font-normal text-muted">잔액·내역</span>
      <ChevronRight className="text-muted" size={17} strokeWidth={1.6} aria-hidden="true" />
    </button>
  )
}

/** 개인화 카드 아래에 옷장 및 AI, 알림 및 환경, 계정 및 앱을 각각 묶는다. */
export function SettingsDrawerList() {
  const { openingPath, openDrawer } = useSettingsDrawerNavigation()

  return (
    <nav className="settings-menu" aria-label="설정 메뉴">
      <Link to="/settings/style-profile" className="settings-profile-card">
        <span className="settings-profile-icon"><Shirt size={24} strokeWidth={1.55} aria-hidden="true" /></span>
        <span className="settings-profile-copy">
          <strong>AI 룩북 프로필</strong>
          <span>체형 · 치수 · 선호 핏</span>
        </span>
        <ChevronRight className="settings-menu-arrow" size={20} strokeWidth={1.6} aria-hidden="true" />
      </Link>

      {menuGroups.map((group) => (
        <section className="settings-menu-group" data-group={group.kind} aria-label={group.title} key={group.title}>
          <h2 className="settings-menu-heading">{group.title}</h2>
          <div className="settings-menu-card">
            {group.items.map(({ path, title, icon: Icon }) => (
              <Link
                key={path}
                to={path}
                className="settings-menu-row"
                data-opening={openingPath === path ? 'true' : undefined}
                onClick={(event) => openDrawer(event, path)}
              >
                <Icon className="settings-menu-icon" size={20} strokeWidth={1.6} aria-hidden="true" />
                <span>{title}</span>
                <ChevronRight className="settings-menu-arrow" size={17} strokeWidth={1.6} aria-hidden="true" />
              </Link>
            ))}
            {group.kind === 'wardrobe' && <CreditMenuRow />}
          </div>
        </section>
      ))}
    </nav>
  )
}
