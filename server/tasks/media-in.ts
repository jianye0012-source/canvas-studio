import type { Ctx } from '../context'
import { localPathOf, readMedia } from '../files'
import type { MediaIn } from '../channels/protocol'
import { ffmpeg } from '../media'

const PROVIDER_IMAGE = new Set(['image/png', 'image/jpeg', 'image/webp'])

/** A media input for a provider: read once, handed over as bytes, a data URL or (when already on the web) its URL. */
export function mediaIn(ctx: Ctx, url: string): MediaIn {
  let cached: Promise<{ data: Buffer; mime: string }> | null = null
  const load = () => {
    cached ??= (async () => {
      const m = await readMedia(ctx, url)
      // providers take PNG, JPEG or WebP: convert the rest (GIF, AVIF, BMP, SVG...) to PNG
      if (m.mime.startsWith('image/') && !PROVIDER_IMAGE.has(m.mime.split(';')[0])) {
        let path: string | null = null
        try { path = localPathOf(ctx, url) } catch { /* remote or inline */ }
        const args = path ? ['-i', path] : ['-i', 'pipe:0']
        const { stdout } = await ffmpeg([...args, '-frames:v', '1', '-f', 'image2', '-c:v', 'png', 'pipe:1'], path ? {} : { input: m.data })
        return { data: stdout, mime: 'image/png' }
      }
      return { data: m.data, mime: m.mime.split(';')[0] }
    })()
    return cached
  }
  return {
    url,
    load,
    async dataUrl() {
      const { data, mime } = await load()
      return `data:${mime};base64,${data.toString('base64')}`
    },
    remoteUrl() {
      if (!/^https?:\/\//.test(url)) return null
      try {
        const u = new URL(url)
        return u.origin === new URL(ctx.origin()).origin || ['127.0.0.1', 'localhost'].includes(u.hostname) ? null : url
      } catch { return null }
    },
  }
}
