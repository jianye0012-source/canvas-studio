type Dropper = new () => { open: () => Promise<{ sRGBHex: string }> }

export const canPickColor = () => 'EyeDropper' in window

export async function pickScreenColor(): Promise<string | null> {
  try {
    return (await new (window as unknown as { EyeDropper: Dropper }).EyeDropper().open()).sRGBHex.toLowerCase()
  } catch {
    return null
  }
}
