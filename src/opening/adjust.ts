export const ADJUST_TABS = {
  light: ['exposure', 'light', 'contrast', 'highlights', 'shadows', 'whites', 'blacks'],
  color: ['temperature', 'tint', 'saturation', 'vibrance'],
  detail: ['sharpen', 'clarity', 'grain'],
  effects: ['vignette', 'bloom', 'glamour'],
} as const

export type AdjustTab = keyof typeof ADJUST_TABS
export type AdjustKey = (typeof ADJUST_TABS)[AdjustTab][number]
export type Adjust = Record<AdjustKey, number>

const KEYS = Object.values(ADJUST_TABS).flat() as AdjustKey[]
export const ONE_SIDED: AdjustKey[] = ['sharpen', 'clarity', 'grain', 'vignette', 'bloom', 'glamour']
export const NEUTRAL = Object.fromEntries(KEYS.map((k) => [k, 0])) as Adjust

export const FILTERS: Record<string, Partial<Adjust>> = {
  auto: { exposure: 8, contrast: 12, highlights: -15, shadows: 18, whites: 10, blacks: -8, vibrance: 15, clarity: 10 },
  vivid: { contrast: 18, saturation: 30, vibrance: 35, clarity: 15, sharpen: 15 },
  cinematic: { contrast: 20, highlights: -25, shadows: 10, temperature: -12, tint: 6, saturation: -12, vignette: 35, grain: 12, blacks: 12 },
  vintage: { exposure: 5, contrast: -15, temperature: 25, tint: 8, saturation: -25, blacks: 25, grain: 30, vignette: 30 },
  blackAndWhite: { saturation: -100, contrast: 25, clarity: 20, grain: 10 },
  pop: { exposure: 6, contrast: 25, saturation: 40, vibrance: 20, bloom: 20, sharpen: 20 },
}

const VERT = `attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}`

const FRAG = `precision highp float;
varying vec2 uv;uniform sampler2D img;uniform vec2 px;
uniform float exposure,light,contrast,highlights,shadows,whites,blacks,temperature,tint,saturation,vibrance,sharpen,clarity,grain,vignette,bloom,glamour;
float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 blur(float r){vec3 s=vec3(0.);for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++)s+=texture2D(img,uv+vec2(float(i),float(j))*px*r).rgb;return s/25.;}
float rand(vec2 co){return fract(sin(dot(co,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  vec3 c=texture2D(img,uv).rgb;
  vec3 near=(texture2D(img,uv+vec2(px.x,0.)).rgb+texture2D(img,uv-vec2(px.x,0.)).rgb+texture2D(img,uv+vec2(0.,px.y)).rgb+texture2D(img,uv-vec2(0.,px.y)).rgb)*.25;
  c+=(c-near)*sharpen*2.;
  if(clarity>0.){vec3 b=blur(6.);float l=luma(c);c+=(c-b)*clarity*1.2*(1.-abs(l-.5)*2.);}
  c*=pow(2.,exposure*1.5);
  c+=light*.25;
  c=(c-.5)*(1.+contrast)+.5;
  float l=luma(c);
  c+=highlights*.35*smoothstep(.45,1.,l);
  c+=shadows*.35*(1.-smoothstep(0.,.55,l));
  c=c/max(.2,1.-whites*.35);
  c=(c-blacks*.12)/max(.2,1.-blacks*.12);
  c.r+=temperature*.12;c.b-=temperature*.12;c.g-=tint*.1;c.rb+=tint*.05;
  float g=luma(c);
  c=mix(vec3(g),c,1.+saturation);
  float sat=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
  c=mix(vec3(luma(c)),c,1.+vibrance*(1.-sat));
  if(bloom>0.||glamour>0.){vec3 b=blur(10.);c+=max(b-.6,0.)*bloom*2.5;c=mix(c,max(c,b),glamour*.6);}
  vec2 d=uv-.5;c*=1.-vignette*smoothstep(.25,.85,length(d)*1.3);
  c+=(rand(uv*vec2(1013.,733.))-.5)*grain*.2;
  gl_FragColor=vec4(clamp(c,0.,1.),1.);
}`

export interface Adjuster { draw: (a: Adjust) => void; dispose: () => void }

function shader(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!
  gl.shaderSource(s, src)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader failed')
  return s
}

export function createAdjuster(canvas: HTMLCanvasElement, image: HTMLImageElement): Adjuster | null {
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, premultipliedAlpha: false })
  if (!gl) return null
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  const prog = gl.createProgram()!
  gl.attachShader(prog, shader(gl, gl.VERTEX_SHADER, VERT))
  gl.attachShader(prog, shader(gl, gl.FRAGMENT_SHADER, FRAG))
  gl.linkProgram(prog)
  gl.useProgram(prog)
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'p')
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  const tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, tex)
  const params = [
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
  ]
  for (const [k, v] of params) gl.texParameteri(gl.TEXTURE_2D, k, v)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
  gl.uniform2f(gl.getUniformLocation(prog, 'px'), 1 / canvas.width, 1 / canvas.height)
  gl.viewport(0, 0, canvas.width, canvas.height)
  const uniforms = Object.fromEntries(KEYS.map((k) => [k, gl.getUniformLocation(prog, k)]))
  return {
    draw: (a) => {
      for (const k of KEYS) gl.uniform1f(uniforms[k], a[k] / 100)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },
    dispose: () => {
      gl.deleteTexture(tex)
      gl.deleteBuffer(buf)
      gl.deleteProgram(prog)
    },
  }
}
