import { t } from '../../platform/i18n'
import { AssetsDrawer } from '../../library/ui/AssetsDrawer'
import { CharacterLibrary } from '../../library/ui/CharacterLibrary'
import { LibraryDialog } from '../../library/ui/LibraryDialog'
import { IconClose } from '../../ui/icons'
import { VersionsPanel } from '../../library/ui/LibraryPanels'
import { useUi } from './uiState'

export function SidePanels() {
  const panel = useUi((s) => s.panel)
  const setPanel = useUi((s) => s.setPanel)
  if (!panel) return null
  if (panel === 'assets') return <AssetsDrawer />
  if (panel === 'library') return <CharacterLibrary />
  if (panel === 'history') return <LibraryDialog />
  return (
    <aside className="cr-side">
      <header><b>{t(`side.${panel}`)}</b><button onClick={() => setPanel(panel)}><IconClose size={16} /></button></header>
      <VersionsPanel />
    </aside>
  )
}
