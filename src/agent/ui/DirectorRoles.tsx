import { useEffect, useRef, useState } from 'react'

import { setPrefs, usePrefs } from '../prefs'
import { t } from '../../platform/i18n'
import { deleteSkill, isRole, loadSkills, parseSkill, ROLE, saveSkill, skillName, useSkills, type Skill } from '../../skills/skills'
import { Modal } from '../../script/ui/Modal'
import { ask } from '../../ui/ask'
import { IconChevron, IconChevronRight, IconUpload, stroke } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import '../../styles/agent.css'

const IconPen = ({ size = 16 }: { size?: number }) => stroke(size, <path d="M12.5 4.5l3 3L7 16H4v-3l8.5-8.5z" />)
const IconPersonAdd = ({ size = 16 }: { size?: number }) => stroke(size, <><circle cx="8" cy="7" r="3" /><path d="M2.5 16.5c.8-3 3-4.5 5.5-4.5s3.5.6 4.5 1.5M15 11v5M12.5 13.5h5" /></>)

const useRoles = () => useSkills((s) => s.mine).filter(isRole)

export function activeRole(): Skill | null {
  const roles = useSkills.getState().mine.filter(isRole)
  return roles.find((r) => r.ref === usePrefs.getState().role) ?? roles[0] ?? null
}

type Editing = { role: Skill | null; name: string; body: string }

function RoleModal({ editing, onClose }: { editing: Editing; onClose: () => void }) {
  const [name, setName] = useState(editing.name)
  const [body, setBody] = useState(editing.body)
  const [error, setError] = useState('')
  const own = editing.role?.id ?? null
  const save = () => saveSkill(own, name, '', body, ROLE).then((ref) => { setPrefs({ role: ref }); onClose() }).catch((e) => setError(e instanceof Error ? e.message : String(e)))
  const remove = async () => {
    if (!own || !await ask({ title: t('director.role.deleteTitle'), message: t('director.role.deleteConfirm', name), confirm: t('director.role.delete'), danger: true })) return
    await deleteSkill(own)
    onClose()
  }
  return (
    <Modal title={t('director.role.modalTitle')} onClose={onClose}>
      <div className="cr-role-form">
        <input autoFocus value={name} placeholder={t('director.role.namePlaceholder')} onChange={(e) => setName(e.target.value)} />
        <label>{t('director.role.rules')}</label>
        <textarea value={body} placeholder={t('director.role.rulesPlaceholder')} onChange={(e) => setBody(e.target.value)} />
        {error && <div className="cr-notice is-error">{error}</div>}
      </div>
      <footer className="cr-sc-modal-foot">
        {own && <button className="cr-sc-ghost is-danger" onClick={() => void remove()}>{t('director.role.delete')}</button>}
        <span className="cr-gen-fill" />
        <button className="cr-sc-ghost" onClick={onClose}>{t('director.role.cancel')}</button>
        <button className="cr-sc-cta" disabled={!name.trim() || !body.trim()} onClick={() => void save()}>{t('director.role.save')}</button>
      </footer>
    </Modal>
  )
}

function importRole(done: (e: Editing) => void) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.md,.txt'
  input.onchange = async () => {
    const file = input.files?.[0]
    if (!file) return
    const { meta, body } = parseSkill(await file.text())
    done({ role: null, name: meta.name || file.name.replace(/\.\w+$/, ''), body })
  }
  input.click()
}

function CustomMenu({ onEdit }: { onEdit: (e: Editing) => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const items: [typeof IconPen, string, () => void][] = [
    [IconPersonAdd, 'create', () => onEdit({ role: null, name: '', body: '' })],
    [IconUpload, 'import', () => importRole(onEdit)],
  ]
  return (
    <>
      <button ref={ref} className={`cr-role-custom${open ? ' is-open' : ''}`} onClick={() => setOpen(!open)}>{t('director.role.custom')}<IconChevron /></button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} placement="bottom" className="cr-role-menu">
        {items.map(([Icon, key, act]) => (
          <button key={key} onClick={() => { setOpen(false); act() }}>
            <Icon size={16} /><span><b>{t(`director.role.${key}`)}</b><small>{t(`director.role.${key}Desc`)}</small></span>
          </button>
        ))}
      </Popover>
    </>
  )
}

export function RolePicker() {
  const roles = useRoles()
  usePrefs((s) => s.role)
  const [editing, setEditing] = useState<Editing | null>(null)
  useEffect(() => { void loadSkills() }, [])
  const current = activeRole()
  const at = roles.findIndex((r) => r === current)
  const pick = (i: number) => setPrefs({ role: roles[i].ref })
  return (
    <div className="cr-roles">
      <div className="cr-roles-head"><span>{t('director.role.pick')}</span><CustomMenu onEdit={setEditing} /></div>
      {current ? (
        <>
          <div className="cr-roles-row">
            <button className="cr-role-step" disabled={at <= 0} title={t('director.role.prev')} onClick={() => pick(at - 1)}><span className="cr-role-flip"><IconChevronRight /></span></button>
            <div className="cr-roles-list">
              {roles.map((r, i) => (
                <button key={r.ref} className={`cr-role-avatar${i === at ? ' is-active' : ''}`} title={skillName(r)} onClick={() => pick(i)}>
                  {skillName(r).slice(0, 1).toUpperCase()}
                </button>
              ))}
            </div>
            <button className="cr-role-step" disabled={at >= roles.length - 1} title={t('director.role.next')} onClick={() => pick(at + 1)}><IconChevronRight /></button>
          </div>
          <div className="cr-role-label">
            <span>{t('director.role.label', skillName(current))}</span>
            <button title={t('director.role.edit')} onClick={() => setEditing({ role: current, name: skillName(current), body: current.body })}><IconPen /></button>
          </div>
        </>
      ) : <div className="cr-roles-empty">{t('director.role.none')}</div>}
      {editing && <RoleModal editing={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
