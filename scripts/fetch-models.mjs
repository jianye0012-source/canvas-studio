// Downloads the ONNX models the app bundles (checked by SHA-256) into models/. Run before packaging.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const REV = '4472b7362082ad9968fee890ca0f1e5aca36b93d'
const MODELS = [
  {
    file: 'depth-anything-v2-small-q8.onnx',
    path: `onnx-community/depth-anything-v2-small/resolve/${REV}/onnx/model_quantized.onnx`,
    sha256: 'fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d',
  },
]
const HOSTS = ['https://huggingface.co', 'https://hf-mirror.com']

const sha = (b) => createHash('sha256').update(b).digest('hex')
mkdirSync(join(root, 'models'), { recursive: true })
for (const m of MODELS) {
  const dest = join(root, 'models', m.file)
  if (existsSync(dest) && sha(readFileSync(dest)) === m.sha256) { console.log(`ok ${m.file}`); continue }
  let done = false
  for (const host of HOSTS) {
    try {
      const res = await fetch(`${host}/${m.path}`, { signal: AbortSignal.timeout(600_000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = Buffer.from(await res.arrayBuffer())
      if (sha(data) !== m.sha256) throw new Error('checksum mismatch')
      writeFileSync(`${dest}.part`, data)
      renameSync(`${dest}.part`, dest)
      console.log(`downloaded ${m.file} from ${host}`)
      done = true
      break
    } catch (e) {
      console.warn(`${host}: ${e.message}`)
    }
  }
  if (!done) { console.error(`could not download ${m.file}`); process.exit(1) }
}
