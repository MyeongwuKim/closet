import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { useImmediateTabNavigation } from './useImmediateTabNavigation'
import { CalendarDays, Grid2X2, Images, Settings } from 'lucide-react'

const navigation = [
  { label: '플래너', to: '/plan', icon: CalendarDays },
  { label: '옷장', to: '/closet', icon: Grid2X2 },
  { label: '코디북', to: '/lookbook', icon: Images },
  { label: '설정', to: '/settings', icon: Settings },
]

interface AppHeaderProps {
  actions?: ReactNode
}

/** 브랜드·주요 메뉴와 호출 화면에서 전달한 조작을 표시한다. */
export function AppHeader({ actions }: AppHeaderProps) {
  const navigateTab = useImmediateTabNavigation()
  return (
    <header className="studio-app-header bg-canvas text-ink">
      <div className="app-header-content mx-auto flex max-w-6xl items-center justify-between px-4 sm:px-8">
        <NavLink to="/plan" className="studio-brand font-editorial" aria-label="wearroom 플래너">wearroom<span className="text-brand-secondary-ink">.</span></NavLink>
        <div className="flex items-center gap-2 sm:gap-4">
          <nav
            className="studio-desktop-nav hidden items-center gap-2 text-sm font-medium md:flex"
            aria-label="주요 메뉴"
          >
            <span className="studio-rail-brand" aria-hidden="true">wearroom<span>.</span></span>
            {navigation.map(({ label, to, icon: Icon }) => (
              <NavLink
                to={to}
                className="studio-desktop-nav-link"
                key={to}
                onClick={(event) => navigateTab(event, to)}
              >
                <Icon size={19} strokeWidth={1.8} aria-hidden="true" /> {label}
              </NavLink>
            ))}
          </nav>
          {actions}
        </div>
      </div>
    </header>
  )
}
