// electron-builder afterPack: keeps only this platform's ONNX Runtime binaries in the unpacked app.
const { rmSync } = require('node:fs')
const { join } = require('node:path')

exports.default = async function afterPack(ctx) {
  const dir = join(ctx.appOutDir, 'resources', 'app.asar.unpacked', 'node_modules', 'onnxruntime-node', 'bin', 'napi-v6')
  for (const os of ['linux', 'win32', 'darwin']) if (os !== ctx.electronPlatformName) rmSync(join(dir, os), { recursive: true, force: true })
}
