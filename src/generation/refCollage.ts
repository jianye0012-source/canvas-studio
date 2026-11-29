export const DIRECT_REFS = 8
const COLUMNS = 3
export const MAX_REF_IMAGES = DIRECT_REFS + COLUMNS * COLUMNS

export const collageSlot = (count: number) => (count > DIRECT_REFS + 1 ? DIRECT_REFS : -1)

export function refTag(i: number, count: number): string {
  if (collageSlot(count) < 0 || i < DIRECT_REFS) return `<Picture ${i + 1}>`
  return `panel ${i - DIRECT_REFS + 1} of the collage <Picture ${DIRECT_REFS + 1}> (panels are numbered left to right, top to bottom)`
}

