const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function swapMention(prompt: string, names: string[], old: string, next: string | null): string {
  if (!old || !prompt.includes(`@${old}`)) return prompt
  const known = [...new Set([...names, old])].filter(Boolean).sort((a, b) => b.length - a.length).map(escape)
  return prompt.replace(new RegExp(`@(${known.join('|')}) ?`, 'g'), (hit, found: string) => {
    if (found !== old) return hit
    return next === null ? '' : `@${next}${hit.endsWith(' ') ? ' ' : ''}`
  })
}
