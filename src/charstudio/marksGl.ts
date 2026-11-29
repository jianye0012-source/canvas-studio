import { loadImage } from '../platform/media'
import { medianLuma, quadProgram } from '../tools/image/mockupGl'

export interface Surface { photo: string; depth: string; mask: string }
export interface Decal { asset: string; x: number; y: number; width: number; rotation: number }

const WARP = 0.5

const VERTEX = `#version 300 es
in vec2 pos;
out vec2 uv;
void main() { uv = vec2(pos.x * 0.5 + 0.5, 0.5 - pos.y * 0.5); gl_Position = vec4(pos, 0.0, 1.0); }`

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D photo, depth, mask, design;
uniform vec2 center, size, texel;
uniform float rotation, warp, median;
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
void main() {
  vec2 step = texel * 8.0;
  float dx = texture(depth, uv + vec2(step.x, 0.0)).r - texture(depth, uv - vec2(step.x, 0.0)).r;
  float dy = texture(depth, uv + vec2(0.0, step.y)).r - texture(depth, uv - vec2(0.0, step.y)).r;
  vec2 q = uv - warp * 0.5 * vec2(dx, dy) - center;
  float c = cos(-rotation), s = sin(-rotation);
  vec2 local = vec2(c * q.x - s * q.y, s * q.x + c * q.y) / size + 0.5;
  if (local.x < 0.0 || local.x > 1.0 || local.y < 0.0 || local.y > 1.0) discard;
  vec4 d = texture(design, local);
  float shade = clamp(lum(texture(photo, uv).rgb) / max(median, 0.05), 0.0, 1.6);
  float a = d.a * texture(mask, uv).r;
  color = vec4(d.rgb * shade * a, a);
}`

const BASE = ['photo', 'depth', 'mask'] as const

export class MarkRenderer {
  private gl: WebGL2RenderingContext
  private program: WebGLProgram
  private base: WebGLTexture[] = []
  private designs = new Map<string, { tex: WebGLTexture; aspect: number }>()
  private median = 0.5
  size: [number, number] = [1, 1]

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true })
    if (!gl) throw new Error('WebGL2 is not available')
    this.gl = gl
    this.program = quadProgram(gl, VERTEX, FRAGMENT)
  }

  private texture(img: HTMLImageElement) {
    const gl = this.gl
    const tex = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return tex
  }

  async load(surface: Surface) {
    const images = await Promise.all(BASE.map((k) => loadImage(surface[k])))
    this.base = images.map((img) => this.texture(img))
    this.size = [images[0].naturalWidth, images[0].naturalHeight]
    this.median = medianLuma(images[0], images[2])
  }

  async prepare(assets: string[]) {
    const missing = [...new Set(assets)].filter((a) => !this.designs.has(a))
    const images = await Promise.all(missing.map(loadImage))
    images.forEach((img, i) => this.designs.set(missing[i], { tex: this.texture(img), aspect: img.naturalHeight / img.naturalWidth }))
  }

  draw(decals: Decal[], width: number, height: number) {
    const { gl, program, canvas } = this
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    gl.viewport(0, 0, width, height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.useProgram(program)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    const at = (n: string) => gl.getUniformLocation(program, n)
    this.base.forEach((tex, i) => {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.uniform1i(at(BASE[i]), i)
    })
    const [pw, ph] = this.size
    gl.uniform2f(at('texel'), 1 / pw, 1 / ph)
    gl.uniform1f(at('warp'), WARP)
    gl.uniform1f(at('median'), this.median)
    gl.uniform1i(at('design'), 3)
    gl.activeTexture(gl.TEXTURE3)
    for (const d of decals) {
      const design = this.designs.get(d.asset)
      if (!design) continue
      gl.bindTexture(gl.TEXTURE_2D, design.tex)
      gl.uniform2f(at('center'), d.x, d.y)
      gl.uniform2f(at('size'), d.width, (d.width * design.aspect * pw) / ph)
      gl.uniform1f(at('rotation'), d.rotation)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
  }

  dispose() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
