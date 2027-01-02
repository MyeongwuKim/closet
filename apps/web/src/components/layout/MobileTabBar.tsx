import {
  CalendarDays,
  Grid2X2,
  Images,
  Settings,
} from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import type { ComponentProps, CSSProperties, Ref } from 'react'
import PillNav from '../react-bits/PillNav'
import { OutfitRecommendationActions } from '../../features/plan/components/OutfitRecommendationActions'
import { useImmediateTabNavigation } from './useImmediateTabNavigation'

const tabs = [
  { label: '플래너', to: '/plan', icon: CalendarDays },
  { label: '옷장', to: '/closet', icon: Grid2X2 },
  { label: '코디북', to: '/lookbook', icon: Images },
  { label: '설정', to: '/settings', icon: Settings },
]

/** React Bits는 href를 제공하고 실제 이동은 브라우저·WebView의 React Router에 맡긴다. */
function RouterPillLink({ href, onClick, ...props }: Omit<ComponentProps<typeof Link>, 'to'> & { href: string }) {
  const navigateTab = useImmediateTabNavigation()
  return <Link to={href} {...props} onClick={(event) => {
    onClick?.(event)
    navigateTab(event, href)
  }} />
}

const navItems = tabs.map(({ label, to, icon: Icon }) => ({
  label, href: to, icon: <Icon size={21} strokeWidth={1.8} aria-hidden="true" />,
}))

/** React Bits의 이동하는 pill을 모바일 도크에 배치한다. 실제 현재 경로와 표시 상태는 라우터에 연결한다. */
export function MobileTabBar({ recommendationRef }: { recommendationRef: Ref<HTMLDivElement> }) {
  const { pathname } = useLocation()
  const activeHref = tabs.find(({ to }) => pathname === to || pathname.startsWith(`${to}/`))?.to ?? ''
  const isMainTab = tabs.some(tab => tab.to === pathname)
  return (
    <div className="color-lab-dock fixed inset-x-3 z-50 md:hidden">
      <PillNav
        items={navItems}
        activeHref={activeHref}
        linkComponent={RouterPillLink}
        ariaLabel="모바일 주요 메뉴"
        layout="joined"
        surface="glass"
        theme="light"
        itemStyle="plain"
        hoverEffect="glide"
        indicator="pill"
        collapse="never"
        intro={false}
        barColor="rgba(255, 255, 255, 0.34)"
        textColor="var(--color-ink)"
        highlightColor="var(--color-sage)"
        highlightTextColor="var(--color-ink)"
        compositorGlide
        className="color-lab-pill-nav"
        style={{
          '--pn-inner': '49px',
          '--pn-pad': '5px',
          '--pn-x': '3px',
          '--pn-font': '12px',
          '--pn-ring': 'var(--color-accent)',
          '--pn-text': 'var(--color-ink)',
          '--pn-blur': 'blur(10px) saturate(1.45) contrast(.55) brightness(1.25)',
          '--pn-edge': 'rgba(255,255,255,.7)',
          '--pn-rim': 'rgba(255,255,255,.95)',
          '--pn-shadow': '0 6px 20px -9px color-mix(in srgb, var(--color-ink) 28%, transparent), 0 1px 3px color-mix(in srgb, var(--color-ink) 10%, transparent)',
          '--pn-pill-shadow': 'inset 0 1px 1px rgba(255,255,255,.9), inset 0 -1px 1px color-mix(in srgb, var(--color-ink) 13%, transparent)',
        } as CSSProperties}
        trailingAction={isMainTab && (
          <div className="mobile-recommendation-slot" ref={recommendationRef}>
            {(pathname === '/lookbook' || pathname === '/settings') && (
              <OutfitRecommendationActions key={pathname} placement="dock" showHistory={false} />
            )}
          </div>
        )}
      />
    </div>
  )
}
