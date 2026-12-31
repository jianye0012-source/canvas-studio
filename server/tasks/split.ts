/** One cell of an image split. */
export interface Cells { rows: number; cols: number; width: number; height: number }

/** A 10×10 grid is already 100 ffmpeg runs; anything bigger is a request that would hold a lane for minutes. */
export const MAX_ROWS = 10
export const MAX_COLS = 10
export const MAX_CELLS = 100

const whole = (value: unknown, fallback: number) => {
  const n = Math.round(Number(value))
  return Number.isFinite(n) && n >= 1 ? n : fallback
}

/**
 * The grid a picture is cut into. Refuses a grid the picture cannot fill rather than writing empty
 * cells, and caps the work a single request can queue.
 */
export function splitCells(width: number, height: number, rowsRaw: unknown, colsRaw: unknown): Cells {
  const rows = whole(rowsRaw, 2)
  const cols = whole(colsRaw, 2)
  if (rows > MAX_ROWS || cols > MAX_COLS || rows * cols > MAX_CELLS) {
    throw new Error(`最多 ${MAX_ROWS}×${MAX_COLS}、共 ${MAX_CELLS} 块（现在是 ${rows}×${cols}）`)
  }
  const cellW = Math.floor(width / cols)
  const cellH = Math.floor(height / rows)
  if (!(width > 0 && height > 0)) throw new Error('读不出图片尺寸，无法切图')
  if (cellW < 1 || cellH < 1) throw new Error(`图片只有 ${width}×${height}，切不成 ${cols}×${rows}`)
  return { rows, cols, width: cellW, height: cellH }
}
