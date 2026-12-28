import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './index.css'
import './styles/dressing-room.css'
import './styles/color-lab.css'
import App from './App.tsx'
import { rememberBrowserSession } from './lib/auth'
import { migrateWebSession } from './lib/graphql'

// 텍스트 입력은 터치로도 :focus-visible이 적용되므로 키보드 탐색을 따로 구분한다.
window.addEventListener('pointerdown', () => document.documentElement.removeAttribute('data-keyboard-focus'), true)
window.addEventListener('keydown', event => {
  if (event.key === 'Tab' || (event.key.startsWith('Arrow') && !(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement))) {
    document.documentElement.setAttribute('data-keyboard-focus', '')
  }
}, true)

void migrateWebSession().then(() => {
  rememberBrowserSession()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
