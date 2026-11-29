export interface BuiltinPalette { id: string; colors: string[] }

export const PALETTES: BuiltinPalette[] = [
  { id: 'teal-orange', colors: ['#0f4c5c', '#1f8a8a', '#e36414', '#f4a259', '#2b2d42'] },
  { id: 'moss-shadow', colors: ['#0e1a14', '#1f3a2c', '#3f6b4a', '#8aa37b', '#d8d2b4'] },
  { id: 'glacier', colors: ['#0b1d2e', '#1e4e79', '#5b8fb9', '#a9c9e2', '#eef5fa'] },
  { id: 'golden-warm', colors: ['#3d2310', '#8a5a1c', '#d49a3a', '#f2c46d', '#fbe7b5'] },
  { id: 'ember', colors: ['#120708', '#4a0f12', '#8c1c13', '#d94f30', '#f2a65a'] },
  { id: 'dusk-rose', colors: ['#2a1b3d', '#6b3e75', '#c06c84', '#f19c79', '#fcd5ce'] },
  { id: 'neon-night', colors: ['#0b0820', '#ff2e88', '#00e5ff', '#7a2cff', '#1c1f4a'] },
  { id: 'harbour-sodium', colors: ['#06141b', '#11324d', '#3c6e71', '#e09f3e', '#f7c873'] },
  { id: 'earth-tone', colors: ['#5b3a29', '#8c5a3c', '#b8865b', '#6b6b3a', '#d9c3a0'] },
  { id: 'sepia-memory', colors: ['#2e2016', '#6f4e37', '#a47551', '#d2b48c', '#f3e9dc'] },
  { id: 'monochrome', colors: ['#000000', '#3a3a3a', '#7a7a7a', '#bdbdbd', '#f5f5f5'] },
  { id: 'desaturated-noir', colors: ['#0d0d0f', '#2f3437', '#5c6466', '#9aa0a0', '#d9d6cf'] },
  { id: 'pastel-daylight', colors: ['#f7d6d0', '#f2e6c9', '#cfe3d4', '#c9d8ef', '#fdfaf3'] },
  { id: 'matcha-cream', colors: ['#4f6f52', '#86a789', '#d2e3c8', '#f5efe0', '#c9a87c'] },
  { id: 'primary-pop', colors: ['#d62828', '#f6c90e', '#1d4ed8', '#f4efe6', '#1b1b1b'] },
  { id: 'candy', colors: ['#ff6f91', '#ffc75f', '#00c9a7', '#845ec2', '#f9f871'] },
]

export interface Composition { id: string; prompt: string }

export const COMPOSITIONS: Composition[] = [
  { id: 'thirds', prompt: 'rule-of-thirds framing: the main subject sits on a third line, off centre, with the horizon on the lower or upper third and open space on the side the subject faces' },
  { id: 'centered', prompt: 'centred framing: the subject placed dead centre of the frame and facing the lens, the background kept simple around it' },
  { id: 'symmetry', prompt: 'symmetrical composition: the frame mirrors left to right around a central axis, architecture and props balanced on both sides' },
  { id: 'diagonal', prompt: 'diagonal composition: the main lines and the subject run from corner to corner across the frame, giving motion and tension' },
  { id: 'l-shape', prompt: 'L-shaped composition: a tall element along one side edge and a strong horizontal along the bottom wrap the subject, which stands in the open corner' },
  { id: 's-curve', prompt: 'S-curve composition: a winding road, river or line of bodies snakes from the foreground deep into the frame' },
  { id: 'frame-in-frame', prompt: 'frame within a frame: the subject is seen through a doorway, window, arch or gap that borders it inside the shot' },
  { id: 'leading-lines', prompt: 'leading lines: rails, corridors, roads or beams of light converge from the frame edges toward the subject and pull the eye to it' },
  { id: 'triangle', prompt: 'triangular composition: the figures and shapes form a stable triangle, wide at the base, with the main subject at the peak' },
  { id: 'negative-space', prompt: 'negative space: a small subject set against a large empty area of sky, wall, water or fog, quiet and isolated' },
  { id: 'golden-spiral', prompt: 'golden spiral composition: the lines of the frame curl in a spiral that ends on the subject\'s face or the key detail' },
  { id: 'layers', prompt: 'layered depth: an out-of-focus foreground element, the subject in the middle ground and a distinct background, three clear planes of depth' },
  { id: 'pattern', prompt: 'repeating pattern: rows of similar shapes, windows, columns or people fill the frame in rhythm, and one element breaks the pattern' },
]

export interface Rhythm { id: string; prompt: string; shots: number[]; beats: string[]; min?: number; build?: boolean }

export const RHYTHMS: Rhythm[] = [
  {
    id: 'one-take', shots: [12], beats: ['the camera moves through the action and reframes instead of cutting'],
    prompt: 'one take',
  },
  {
    id: 'shot-reverse', shots: [2.5, 2, 2.5, 2, 2, 1.5],
    beats: ['over-the-shoulder close-up on the first person', 'reverse over-the-shoulder close-up on the second person'],
    prompt: 'shot / reverse shot between the two people as they speak, both kept on the same side of the 180-degree line with matching eyelines',
  },
  {
    id: 'cross-cut', shots: [3, 3, 2, 2, 1, 1], beats: ['the first place', 'the second place, at the same moment'],
    prompt: 'cross-cutting between two places at the same moment, the cuts getting shorter as the two lines of action converge',
  },
  {
    id: 'montage', shots: [1.5, 1, 1.5, 1, 1.5, 1, 1.5], beats: ['a different place or moment'],
    prompt: 'montage of short shots of different places and moments that add up to one idea, cut on the beat',
  },
  {
    id: 'match-cut', shots: [5, 5],
    beats: ['the first place or time', 'another place or time that continues the shape, movement and framing of the end of shot 1'],
    prompt: 'match cut: the shape, movement or framing at the end of the first shot continues in the second shot in another place or time',
  },
  {
    id: 'jump-cut', shots: [1.5, 1.5, 1.5, 1.5, 1.5, 1.5], beats: ['the same framing, the subject jumped forward in time'],
    prompt: 'jump cuts inside the same framing: the subject jumps forward in time on every cut, restless and urgent',
  },
  {
    id: 'slow-build', shots: [4.5, 3, 2, 1.5, 1], build: true, beats: ['wide shot of the whole scene', 'medium shot', 'close-up', 'tight close-up'],
    prompt: 'slow build: open on the longest, widest shot, then every following shot is closer and shorter, ending on a tight close-up',
  },
  {
    id: 'fast-cut', shots: [0.7, 0.6, 0.8, 0.5, 0.7, 0.6, 0.8, 0.5, 0.7, 0.6], min: 0.5, beats: ['a new angle and shot size'],
    prompt: 'fast cutting: very short shots, changing angle and shot size on every cut, high energy',
  },
  {
    id: 'reveal-take', shots: [12], beats: ['it starts on a close detail and slowly pulls or tracks back to reveal the whole scene in the last seconds'],
    prompt: 'long take reveal',
  },
]
