import { diffLines } from 'diff'

import { t } from '../../platform/i18n'
import type { Stat } from './SkillTree'

type Kind = 'same' | 'added' | 'removed'
interface Row { kind: Kind; num: number; text: string }

function rows(original: string, modified: string): Row[] {
  const out: Row[] = []
  let oldNum = 0
  let newNum = 0
  for (const part of diffLines(original, modified)) {
    const lines = part.value.replace(/\n$/, '').split('\n')
    for (const text of lines) {
      if (part.removed) out.push({ kind: 'removed', num: ++oldNum, text })
      else if (part.added) out.push({ kind: 'added', num: ++newNum, text })
      else { oldNum++; out.push({ kind: 'same', num: ++newNum, text }) }
    }
  }
  return out
}

export function diffStat(original: string, modified: string): Stat | null {
  let added = 0
  let removed = 0
  for (const part of diffLines(original, modified)) {
    if (part.added) added += part.count ?? 0
    if (part.removed) removed += part.count ?? 0
  }
  return added || removed ? { added, removed } : null
}

export function SkillDiff({ original, modified }: { original: string; modified: string }) {
  if (original === modified) return <div className="cr-skill-hint">{t('skills.noChanges')}</div>
  return (
    <div className="cr-skill-diff">
      {rows(original, modified).map((r, i) => (
        <div key={i} className={`cr-skill-diff-row is-${r.kind}`}>
          <span className="cr-skill-diff-num">{r.num}</span>
          <span className="cr-skill-diff-text">{r.text || ' '}</span>
        </div>
      ))}
    </div>
  )
}
