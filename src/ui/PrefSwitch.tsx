import '../styles/agent.css'

export function PrefSwitch({ title, desc, checked, disabled, onChange }: { title: string; desc: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className={`cr-pref${disabled ? ' is-disabled' : ''}`}>
      <span><b>{title}</b><small>{desc}</small></span>
      <span className="cr-switch"><input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /><span /></span>
    </label>
  )
}
