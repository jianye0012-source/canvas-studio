interface Gear<T extends string | number> { id: T; prompt: string }

const BODIES: Gear<string>[] = [
  { id: 'Arri Alexa 35', prompt: 'large-sensor digital cinema image with soft highlight roll-off and natural skin tones' },
  { id: 'Arri Alexa Mini LF', prompt: 'large-format digital image with shallow depth and a gentle wide perspective' },
  { id: 'Panavision DXL2', prompt: 'large-format 8K image with rich contrast and creamy falloff' },
  { id: 'RED V-Raptor', prompt: 'crisp high-resolution digital image with punchy contrast and fine detail' },
  { id: 'Sony Venice 2', prompt: 'full-frame digital image with clean shadows and saturated but natural colour' },
  { id: 'Arriflex 416', prompt: 'Super 16 film with visible grain, softer detail and organic colour' },
  { id: 'IMAX 70mm', prompt: 'IMAX 70mm film with immense detail, deep blacks and a towering sense of scale' },
  { id: 'Super 8', prompt: 'Super 8 home-movie film with heavy grain, warm faded colour, soft edges and slight gate weave' },
  { id: 'Hasselblad X2D', prompt: 'medium-format still image with extreme detail and a smooth tonal range' },
]

const LENSES: Gear<string>[] = [
  { id: 'Arri Signature Prime', prompt: 'clean modern rendering, smooth round bokeh, almost no distortion' },
  { id: 'Cooke S4/i', prompt: 'warm gentle rendering with soft contrast on faces' },
  { id: 'Zeiss Supreme Prime', prompt: 'sharp, neutral, high-contrast rendering' },
  { id: 'Panavision C-Series Anamorphic', prompt: 'anamorphic oval bokeh, horizontal blue flares and slight curvature at the edges' },
  { id: 'Leica Summilux-C', prompt: 'bright crisp image with a fast, smooth focus falloff' },
  { id: 'Canon K35', prompt: 'vintage 1970s glass with lower contrast, warm flares and a glow around highlights' },
  { id: 'Helios 44', prompt: 'swirling vintage bokeh and soft corners' },
  { id: 'Lomo Anamorphic', prompt: 'vintage anamorphic with streaky flares, swirling bokeh and imperfect character' },
]

const FOCALS: Gear<number>[] = [
  { id: 14, prompt: 'ultra-wide view with exaggerated perspective and deep space' },
  { id: 24, prompt: 'wide view that keeps the surroundings in frame, slight stretch at the edges' },
  { id: 35, prompt: 'natural documentary perspective' },
  { id: 50, prompt: 'perspective close to the human eye' },
  { id: 75, prompt: 'gentle compression that flatters faces' },
  { id: 85, prompt: 'portrait compression with the background pushed back and the subject isolated' },
  { id: 125, prompt: 'telephoto compression that stacks the planes of the scene flat' },
]

const APERTURES: Gear<number>[] = [
  { id: 1.4, prompt: 'razor-thin focus, the background melted into bokeh' },
  { id: 2, prompt: 'very shallow depth of field' },
  { id: 2.8, prompt: 'shallow depth of field, the background soft but readable' },
  { id: 4, prompt: 'moderate depth of field' },
  { id: 5.6, prompt: 'most of the scene in focus' },
  { id: 8, prompt: 'deep focus' },
  { id: 11, prompt: 'everything sharp from the foreground to the horizon' },
]

export interface CameraPick { body?: string; lens?: string; focal?: number; aperture?: number }

export type CameraField = keyof CameraPick

export const CAMERA_FIELDS: CameraField[] = ['body', 'lens', 'focal', 'aperture']

export const GEAR: { [K in CameraField]: Gear<string | number>[] } = { body: BODIES, lens: LENSES, focal: FOCALS, aperture: APERTURES }

export const gearOf = (field: CameraField, id: string | number | undefined) => GEAR[field].find((g) => g.id === id)

export const gearLabel = (field: CameraField, id: string | number) => (field === 'focal' ? `${id}mm` : field === 'aperture' ? `f/${id}` : String(id))

export function cameraPrompt(c: CameraPick | undefined): string {
  if (!c) return ''
  const parts: string[] = []
  const body = gearOf('body', c.body)
  const lens = gearOf('lens', c.lens)
  const focal = gearOf('focal', c.focal)
  const aperture = gearOf('aperture', c.aperture)
  if (body) parts.push(`shot on ${body.id} (${body.prompt})`)
  if (lens) parts.push(`${lens.id} lens (${lens.prompt})`)
  if (focal) parts.push(`${focal.id}mm focal length (${focal.prompt})`)
  if (aperture) parts.push(`f/${aperture.id} (${aperture.prompt})`)
  return parts.length ? `Camera: ${parts.join('; ')}.` : ''
}
