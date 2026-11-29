import { useState } from 'react'

import { composePrompts, promptState } from '../compose'
import { t } from '../../platform/i18n'
import { scriptOf, shotKey } from '../script'
import type { NodeOf } from '../../canvas/store'
import { Modal, Check } from './Modal'

export function ComposeDialog({ node, onClose }: { node: NodeOf<'script'>; onClose: () => void }) {
  const script = node.data.script!
  const all = script.shots.map(shotKey)
  const [picked, setPicked] = useState(() => script.shots.filter((s) => promptState(s) === 'empty').map(shotKey))
  const [agent, setAgent] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const toggle = (key: string) => setPicked(picked.includes(key) ? picked.filter((k) => k !== key) : [...picked, key])

  const submit = async () => {
    setBusy(true)
    setError('')
    try {
      const { done, failed } = await composePrompts(node.id, picked, agent)
      if (!failed) return onClose()
      const shots = scriptOf(node.id)?.shots ?? []
      setPicked(picked.filter((k) => promptState(shots.find((s) => shotKey(s) === k)!) !== 'ready'))
      setError(t('shots.composePartial', done, failed))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={t('shots.composeTitle')} onClose={onClose}>
      <div className="cr-sc-list">
        {script.shots.map((s) => (
          <label key={shotKey(s)} className="cr-sc-item">
            <Check on={picked.includes(shotKey(s))} onClick={() => toggle(shotKey(s))} />
            <b>{t('shots.shotN', s.number)}</b>
            <span>{s.plot || t('shots.emptyShot')}</span>
            {promptState(s) !== 'empty' && <em>{t(promptState(s) === 'stale' ? 'shots.promptStale' : 'shots.composedTag')}</em>}
          </label>
        ))}
      </div>
      <footer className="cr-sc-modal-foot">
        <Check on={picked.length === all.length} onClick={() => setPicked(picked.length === all.length ? [] : all)} />
        <b>{t('shots.selectAll')}</b>
        <span className="cr-sc-muted">{t('shots.selected', picked.length, all.length)}</span>
        <span className="cr-gen-fill" />
        {error && <span className="cr-sc-error" title={error}>{error}</span>}
        <label className="cr-sc-radio" title={t('shots.smartTip')}><input type="radio" checked={agent} onChange={() => setAgent(true)} />{t('shots.smart')}</label>
        <label className="cr-sc-radio" title={t('shots.concatTip')}><input type="radio" checked={!agent} onChange={() => setAgent(false)} />{t('shots.concat')}</label>
        <button className="cr-sc-cta" disabled={busy || !picked.length} onClick={() => void submit()}>{busy ? t('shots.composing') : t('shots.confirmCompose')}</button>
      </footer>
    </Modal>
  )
}
