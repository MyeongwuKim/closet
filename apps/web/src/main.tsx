import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './index.css'
import './styles/dressing-room.css'
import './styles/color-lab.css'
import App from './App.tsx'
import { rememberBrowserSession } from './lib/auth'
import { migrateWebSession } from './lib/graphql'

void migrateWebSession().then(() => {
  rememberBrowserSession()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
