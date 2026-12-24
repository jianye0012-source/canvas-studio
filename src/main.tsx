import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import '@xyflow/react/dist/base.css'
import { initLocale } from './platform/i18n'
import { initTheme } from './platform/theme'
import './styles/tokens.css'
import './styles/app.css'

initTheme()
await initLocale()
const [{ App }, { importSubjects }] = await Promise.all([import('./App'), import('./library/assets')])
await importSubjects().catch(() => null)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
