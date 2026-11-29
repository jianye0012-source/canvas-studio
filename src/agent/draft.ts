export function keepEdits<T extends Record<string, unknown>>(fresh: T, draft: T, edited: Set<string>): T {
  return { ...fresh, ...Object.fromEntries([...edited].filter((k) => k in draft).map((k) => [k, draft[k]])) }
}
