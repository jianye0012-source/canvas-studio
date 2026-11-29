import { useEffect, useState } from 'react'
import { create } from 'zustand'

import { rotateImage } from '../transform'
import { t } from '../../../platform/i18n'
import type { ReelNode } from '../../../canvas/store'
import { ask } from '../../../ui/ask'
import { IconClose } from '../../../ui/icons'
import { IconBtn, Sep } from '../../ui/Bar'
import { IconAngle, IconFlipX, IconFlipY, IconRotate90 } from '../../ui/icons'
import { useTool } from '../../mode'

interface Turn { angle: number; flipX: boolean; flipY: boolean }

const START: Turn = { angle: 0, flipX: false, flipY: false }
const useTurn = create<Turn>(() => START)

const norm = (a: number) => ((Math.round(a) % 360) + 360) % 360

const changed = ({ angle, flipX, flipY }: Turn) => angle !== 0 || flipX || flipY

export async function exitRotate(node: ReelNode, src: string) {
  const turn = useTurn.getState()
  const save = changed(turn) && await ask({
    title: t('parity.rotateExitTitle'),
    message: t('parity.rotateExitMessage'),
    confirm: t('tb.save'),
    cancel: t('parity.rotateDiscard'),
  })
  if (save) await rotateImage(node, src, turn.angle, turn.flipX, turn.flipY)
  useTool.getState().close()
}

export function RotateLayer({ src, aspect }: { src: string; aspect: number }) {
  const { angle, flipX, flipY } = useTurn()
  const [c, s] = [Math.abs(Math.cos((angle * Math.PI) / 180)), Math.abs(Math.sin((angle * Math.PI) / 180))]
  const k = Math.min(aspect / (aspect * c + s), 1 / (aspect * s + c))
  return (
    <div className="cr-rotate-stage">
      <img src={src} draggable={false} style={{ transform: `rotate(${angle}deg) scale(${flipX ? -k : k}, ${flipY ? -k : k})` }} />
    </div>
  )
}

export function RotateBar({ node, src }: { node: ReelNode; src: string }) {
  const turn = useTurn()
  const close = useTool((s) => s.close)
  const [busy, setBusy] = useState(false)
  useEffect(() => () => useTurn.setState(START), [])
  const save = async () => {
    setBusy(true)
    try {
      await rotateImage(node, src, turn.angle, turn.flipX, turn.flipY)
      close()
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <button className="cr-tb-btn" onClick={() => void exitRotate(node, src)}><IconClose size={16} /><span>{t('tb.rotate.title')}</span></button>
      <Sep />
      <label className="cr-tb-angle" title={t('tb.rotate.angle')}>
        <IconAngle />
        <input type="number" min={0} max={360} value={turn.angle} onChange={(e) => useTurn.setState({ angle: norm(Number(e.target.value)) })} />°
      </label>
      <input className="cr-tb-range" type="range" min={0} max={359} value={turn.angle} title={t('tb.rotate.angle')} onChange={(e) => useTurn.setState({ angle: Number(e.target.value) })} />
      <Sep />
      <IconBtn icon={<IconRotate90 />} title={t('tb.rotate.turn')} onClick={() => useTurn.setState({ angle: norm(turn.angle + 90) })} />
      <IconBtn icon={<IconFlipX />} title={t('tb.rotate.flipX')} active={turn.flipX} onClick={() => useTurn.setState({ flipX: !turn.flipX })} />
      <IconBtn icon={<IconFlipY />} title={t('tb.rotate.flipY')} active={turn.flipY} onClick={() => useTurn.setState({ flipY: !turn.flipY })} />
      <button className="cr-tb-save" disabled={busy || !changed(turn)} onClick={() => void save()}>{t('tb.save')}</button>
    </>
  )
}
