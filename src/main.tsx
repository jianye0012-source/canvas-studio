import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import '@xyflow/react/dist/base.css'
import { initLocale } from './platform/i18n'
import { initTheme } from './platform/theme'
import './styles/tokens.css'
import './styles/app.css'

initTheme()
await initLocale()
const { App } = await import('./App')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
