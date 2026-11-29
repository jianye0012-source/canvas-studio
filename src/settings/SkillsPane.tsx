import { useEffect } from 'react'

import { loadSkills, useSkills } from '../skills/skills'

/** Skill: playbooks the agent follows. The library and editor are the canvas' own; this pane opens them. */
export function SkillsPane() {
  const mine = useSkills((s) => s.mine)
  useEffect(() => { void loadSkills() }, [])
  return (
    <div className="cs-pane">
      <div className="cs-pane-head">
        <div><h2>Skill</h2><p>Skill 是给 Agent 的做事手册（Markdown）：比如“短剧三幕结构”“产品广告分镜”。在聊天框选一个 Skill，Agent 就按它来做。内置了一组影视类 Skill，也可以写自己的，或把别人的 SKILL.md 导入。</p></div>
      </div>
      <div className="cs-row">
        <button className="cs-btn is-primary" onClick={() => useSkills.setState({ library: true })}>打开 Skill 库</button>
        <button className="cs-btn" onClick={() => useSkills.setState({ editing: { skill: null } })}>新建 Skill</button>
        <button className="cs-btn" onClick={() => useSkills.setState({ intake: true })}>对话生成 Skill</button>
      </div>
      <h3>我的 Skill（{mine.length}）</h3>
      {!mine.length && <div className="cs-empty">还没有自己的 Skill。</div>}
      <div className="cs-list">
        {mine.map((s) => (
          <div key={s.ref} className="cs-card">
            <div className="cs-card-main" onClick={() => useSkills.setState({ library: true, detail: s.ref })}><b>{s.meta.name || s.id}</b><small>{s.meta.description}</small></div>
          </div>
        ))}
      </div>
    </div>
  )
}
