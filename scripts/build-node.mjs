// Bundles the Electron main process, its preload script and the standalone server with esbuild.
import { build } from 'esbuild'

const common = { bundle: true, platform: 'node', target: 'node22', sourcemap: true, logLevel: 'info', external: ['electron', 'ffmpeg-static', 'onnxruntime-node', 'node:*'] }

await Promise.all([
  build({ ...common, entryPoints: ['electron/main.ts'], outfile: 'build/electron/main.cjs', format: 'cjs' }),
  build({ ...common, entryPoints: ['electron/preload.ts'], outfile: 'build/electron/preload.cjs', format: 'cjs' }),
  build({
    ...common,
    entryPoints: ['server/standalone.ts'],
    outfile: 'build/server/standalone.mjs',
    format: 'esm',
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  }),
])
