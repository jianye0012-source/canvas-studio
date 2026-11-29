import { t } from '../platform/i18n'
import { shortId } from '../platform/id'
import { openProject } from '../canvas/projects'
import { IconCharacter } from '../ui/assetIcons'
import { IconImage, IconScissors, IconScript, IconSpark } from '../ui/icons'
import '../styles/home.css'

export const newProject = (start?: string) => openProject(shortId() + shortId(), start)

/** ComfyReel showed one tile per installed model; models now come from the channels, so the quick buttons cover them. */
export function ModelTiles() {
  return null
}

const FEATURES: [string, typeof IconImage][] = [['script', IconScript], ['director', IconSpark], ['characters', IconCharacter], ['edit', IconScissors]]

export function Features() {
  return (
    <>
      <div className="cr-home-head-row"><h2>{t('home.features')}</h2></div>
      <div className="cr-home-features">
        {FEATURES.map(([key, Icon]) => (
          <button key={key} onClick={() => newProject(key)}>
            <span className={`cr-home-feature-cover is-${key}`}><Icon size={44} /></span>
            <span className="cr-home-feature-name">{t(`home.feature.${key}`)}</span>
          </button>
        ))}
      </div>
    </>
  )
}
