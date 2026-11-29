import { t } from '../platform/i18n'
import { shortId } from '../platform/id'
import { modelOf } from '../generation/models'
import { openProject } from '../canvas/projects'
import { IconCharacter } from '../ui/assetIcons'
import { IconImage, IconScissors, IconScript, IconSpark, IconVideo } from '../ui/icons'
import '../styles/home.css'

export const newProject = (start?: string) => openProject(shortId() + shortId(), start)

const MODEL_TILES: [string, typeof IconImage][] = [['@video', IconVideo], ['@image', IconImage], ['@image', IconImage]]

export function ModelTiles() {
  return (
    <>
      {MODEL_TILES.map(([id, Icon]) => {
        const model = modelOf(id)!
        return <button key={id} title={model.desc} onClick={() => newProject(`${model.kind}:${id}`)}><span><Icon size={26} /></span>{model.label}</button>
      })}
    </>
  )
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
