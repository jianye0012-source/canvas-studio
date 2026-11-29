import { ACTION_NAMES, JOINT_NAMES, START_POSE_NAMES, parse, type JointTarget, type PosecodeIR, type TimingMode } from 'posecode-parser'

import { MAX_DURATION, cloneAngles, DEFAULT_JOINT_ANGLES, type CharacterTrack, type Composition, type JointAngles, type TransformKey } from './model'
import { ensureTrack } from './trackEdit'
import { upsertKey } from './timeline'

/**
 * AI white-model animation: a language model writes the movement in Posecode (https://github.com/posecode-dev/posecode, a
 * small text language for human motion: timed steps of joint targets in degrees), the Posecode parser checks it and clamps
 * every angle to a human range of motion, and here it becomes pose and transform keyframes of a 3D director mannequin.
 */

export interface PerformedMotion {
  name: string
  /** seconds, all repeats included */
  duration: number
  /** times from the start of the motion */
  poses: { time: number; jointAngles: JointAngles }[]
  /** the figure's own frame: x to its left, z forward, metres; turn in degrees to its left */
  root: { time: number; x: number; z: number; turn: number }[]
  warnings: string[]
}

export class PosecodeError extends Error {
  constructor(readonly errors: string[]) {
    super(errors.join('\n'))
  }
}

type Euler = { x: number; y: number; z: number }
type BoneState = Record<string, Euler>

/** Absolute bone angles of Posecode's built-in start poses that the mannequin can show. */
const START: Record<string, BoneState> = {
  seated: { hip_left: { x: -90, y: 0, z: 0 }, hip_right: { x: -90, y: 0, z: 0 }, knee_left: { x: 90, y: 0, z: 0 }, knee_right: { x: 90, y: 0, z: 0 } },
  'first-position': { hip_left: { x: 0, y: 40, z: 0 }, hip_right: { x: 0, y: -40, z: 0 } },
}

const get = (s: BoneState, bone: string): Euler => s[bone] ?? { x: 0, y: 0, z: 0 }

function applyTargets(state: BoneState, targets: JointTarget[]): BoneState {
  const next: BoneState = { ...state }
  for (const t of targets) {
    const cur = { ...get(next, t.boneId) }
    for (const axis of t.axes ?? (['x', 'y', 'z'] as const)) cur[axis] = t.euler[axis]
    next[t.boneId] = cur
  }
  return next
}

/**
 * Posecode bone angles to the mannequin's joints. Posecode: X flexes (sign per joint), Y rotates about the bone, Z moves
 * sideways, with the left side mirrored. The mannequin: arm/leg raise is flexion, straddle is abduction, arm turn 90 lets
 * the elbow bend forward (lower is inward rotation), leg turn is outward rotation, torso and head turn and tilt to the left.
 * Wrists, ankles and fingers have no mannequin joint and are left out.
 */
export function toJointAngles(state: BoneState): JointAngles {
  const a = cloneAngles(DEFAULT_JOINT_ANGLES)
  const b = (bone: string) => get(state, bone)
  for (const [side, sign] of [['left', 1], ['right', -1]] as const) {
    const s = side[0] as 'l' | 'r'
    const shoulder = b(`shoulder_${side}`)
    a[`${s}_arm`] = { raise: -shoulder.x, straddle: Math.max(-30, shoulder.z * sign), turn: 90 + shoulder.y * sign }
    a[`${s}_elbow`] = { bend: Math.min(150, 8 - b(`elbow_${side}`).x) }
    const hip = b(`hip_${side}`)
    a[`${s}_leg`] = { raise: -hip.x, straddle: hip.z * sign, turn: hip.y * sign }
    a[`${s}_knee`] = { bend: Math.max(0, b(`knee_${side}`).x) }
  }
  const spine = b('spine')
  const chest = b('chest')
  a.torso = { bend: 2 + spine.x + chest.x + b('pelvis').x, turn: spine.y + chest.y, tilt: spine.z + chest.z }
  const neck = b('neck')
  const head = b('head')
  a.head = { nod: -10 + neck.x + head.x, turn: neck.y + head.y, tilt: neck.z + head.z }
  return a
}

/** Fraction of a step done at fraction `t` of its time, for each Posecode timing mode. */
const EASE: Record<TimingMode, (t: number) => number> = {
  linear: (t) => t,
  flow: (t) => t * t * (3 - 2 * t),
  settle: (t) => 1 - (1 - t) ** 3,
  drive: (t) => t ** 2.2,
  snap: (t) => 1 - (1 - t) ** 6,
}
const SAMPLES = [0.25, 0.5, 0.75]

function mix(a: JointAngles, b: JointAngles, k: number): JointAngles {
  const out = cloneAngles(a)
  for (const joint of Object.keys(out) as (keyof JointAngles)[]) {
    const o = out[joint] as Record<string, number>
    const to = b[joint] as Record<string, number>
    for (const ch of Object.keys(o)) o[ch] = +(o[ch] + (to[ch] - o[ch]) * k).toFixed(2)
  }
  return out
}

/** Parses and checks Posecode, then lays its steps out in time; throws PosecodeError with the parser's messages. */
export function compilePosecode(source: string, maxSeconds = MAX_DURATION): PerformedMotion {
  const { ir, errors, warnings } = parse(source)
  if (!ir || errors.length) throw new PosecodeError(errors.map((e) => `line ${e.line}: ${e.message}`))
  return perform(ir, maxSeconds, warnings.map((w) => `line ${w.line}: ${w.joint} ${w.action} ${w.requested}° clamped to ${w.clamped}°`))
}

function perform(ir: PosecodeIR, maxSeconds: number, warnings: string[]): PerformedMotion {
  const notes = [...warnings]
  if (ir.startPose && ['plank', 'supine', 'prone'].includes(ir.startPose)) notes.push(`start pose ${ir.startPose} is shown standing: the mannequin cannot lie down`)
  let state = applyTargets({ ...(START[ir.startPose ?? ''] ?? {}) }, ir.startPoseOverrides ?? [])
  let angles = toJointAngles(state)
  let root = { x: 0, z: 0, turn: 0 }
  const poses = [{ time: 0, jointAngles: angles }]
  const roots = [{ time: 0, ...root }]
  let time = 0
  const steps = Array.from({ length: Math.max(1, ir.repeat) }, () => ir.phases).flat()
  for (const step of steps) {
    if (time >= maxSeconds - 1e-3) { notes.push(`motion cut at ${maxSeconds}s`); break }
    const dur = Math.max(0.05, step.durationSec)
    state = applyTargets(state, step.targets)
    const next = toJointAngles(state)
    const ease = EASE[step.easing] ?? EASE.flow
    const nextRoot = { x: step.travel?.x ?? root.x, z: step.travel?.z ?? root.z, turn: step.turnDeg ?? root.turn }
    const moves = nextRoot.x !== root.x || nextRoot.z !== root.z || nextRoot.turn !== root.turn
    for (const f of [...SAMPLES, 1]) {
      const at = +(time + dur * f).toFixed(3)
      if (at > maxSeconds + 1e-3) break
      const k = f === 1 ? 1 : ease(f)
      poses.push({ time: at, jointAngles: f === 1 ? next : mix(angles, next, k) })
      if (moves) roots.push({ time: at, x: root.x + (nextRoot.x - root.x) * k, z: root.z + (nextRoot.z - root.z) * k, turn: root.turn + (nextRoot.turn - root.turn) * k })
    }
    angles = next
    root = nextRoot
    time += dur
  }
  const duration = Math.min(maxSeconds, +time.toFixed(3))
  return { name: ir.name, duration, poses, root: roots.length > 1 ? roots : [], warnings: notes }
}

/**
 * Puts a motion on a character from `start` seconds: its pose keyframes in that span are replaced, and travel and turns
 * become position and rotation keys in the character's own frame. The timeline grows to fit, up to the 15 second limit.
 */
export function applyMotion(c: Composition, characterId: string, motion: PerformedMotion, start: number, cameraName: string): Composition {
  const ch = c.characters.find((e) => e.id === characterId)
  if (!ch) return c
  const made = ensureTrack(c, characterId, cameraName)
  if (!made) return c
  const [base, ref] = made
  const track = ref.track as CharacterTrack
  const end = Math.min(MAX_DURATION, start + motion.duration)
  const inSpan = (t: number) => t >= start - 1e-3 && t <= end + 1e-3
  let poseKeys = track.poseKeyframes.filter((k) => !inSpan(k.time))
  for (const p of motion.poses) if (start + p.time <= MAX_DURATION + 1e-3) poseKeys = upsertKey(poseKeys, { time: +(start + p.time).toFixed(3), jointAngles: p.jointAngles })
  let transform: TransformKey[] = track.transformKeyframes
  if (motion.root.length) {
    const yaw = (ch.rotation.y * Math.PI) / 180
    transform = transform.filter((k) => !inSpan(k.time))
    for (const r of motion.root) {
      const time = +(start + r.time).toFixed(3)
      if (time > MAX_DURATION + 1e-3) break
      const position = { x: +(ch.position.x + r.x * Math.cos(yaw) + r.z * Math.sin(yaw)).toFixed(3), y: ch.position.y, z: +(ch.position.z - r.x * Math.sin(yaw) + r.z * Math.cos(yaw)).toFixed(3) }
      transform = upsertKey(transform, { time, position, rotation: { ...ch.rotation, y: +(ch.rotation.y + r.turn).toFixed(2) } })
    }
  }
  const next: CharacterTrack = { ...track, poseKeyframes: poseKeys, transformKeyframes: transform }
  const tl = base.animation
  return {
    ...base,
    characters: base.characters.map((e) => (e.id === characterId ? { ...e, pose: 'custom' } : e)),
    animation: { ...tl, duration: Math.max(tl.duration, Math.ceil(end * 10) / 10), characterTracks: tl.characterTracks.map((t) => (t.id === next.id ? next : t)) },
  }
}

/** How to write Posecode, for the model; built from the parser's own vocabulary so the two never drift apart. */
export const POSECODE_GUIDE = `You write human body motion in Posecode for a 3D previs mannequin. Reply with the Posecode document only, in one \`\`\`posecode block.

Format (indentation matters, two spaces per level):
\`\`\`posecode
posecode exercise "Short name"
  rig humanoid
  pose start = standing
  step "Name" 1.2s flow:
    hips: flex 80
    knees: flex 95
  step "Back up" 1s settle:
    hips: flex 0
    knees: flex 0
  repeat 2
\`\`\`

Rules:
- Each step has a duration in seconds and a timing mode: ${['flow', 'settle', 'drive', 'snap', 'linear'].join(', ')}. flow = smooth, settle = slows into the pose, drive = speeds up, snap = very fast.
- Joint lines are "<joint>: <action> <degrees>". Angles are absolute from standing with arms at the sides, and stay until changed. "<joint>: hold neutral" returns a joint to 0.
- Joints: ${JOINT_NAMES.filter((j) => !/thumb|index|middle|ring|pinky|fingers/.test(j)).join(', ')}. Plural names move both sides; *_left / *_right move one side.
- Actions: ${ACTION_NAMES.join(', ')}. shoulders: flex (arm forward/up, 180 = overhead), extend (back), abduct (sideways, 90 = T-pose), rotate-in/out. elbows and knees: flex. hips: flex (thigh forward), extend, abduct, rotate-in/out. spine, neck, head: flex (bend forward), extend, abduct (lean to the right), adduct (lean left), twist-left/right. chest: flex, extend, twist-left/right. pelvis: hinge (tip forward from the hips).
- Whole-body moves inside a step: "turn: <degrees>" sets the facing at the end of the step (positive turns left, absolute, carried forward); "travel: <x> <z>" sets the ground position in metres from the start (z forward, x to the figure's left, absolute, carried forward). Walking 2 m forward over 2 s: one step of 2s with travel: 0 2, plus alternating leg and arm swings in shorter steps.
- Start poses: ${START_POSE_NAMES.filter((p) => !['plank', 'supine', 'prone'].includes(p)).join(', ')}. The mannequin cannot lie down.
- "repeat N" at the end repeats all steps. Keep the whole motion within 12 seconds.
- Wrists, ankles and fingers are ignored by the mannequin; express the action with arms, legs, torso and head.
- Act it out like a performer: real timing, anticipation before big moves, a held pose at the end.`

/** The Posecode block of a model's reply. */
export function extractPosecode(text: string): string {
  const fenced = text.match(/```(?:posecode)?\s*\n([\s\S]*?)```/)
  const body = (fenced ? fenced[1] : text).replace(/^\s*\n/, '')
  const start = body.search(/^\s*posecode\s/m)
  return (start > 0 ? body.slice(start) : body).trimEnd() + '\n'
}

/** Asks a model for the motion described, retrying once with the parser's errors. */
export async function writeMotion(description: string, ask: (prompt: string, system: string) => Promise<string>): Promise<{ source: string; motion: PerformedMotion }> {
  let prompt = `Motion to perform: ${description}`
  for (let attempt = 0; ; attempt++) {
    const source = extractPosecode(await ask(prompt, POSECODE_GUIDE))
    try {
      return { source, motion: compilePosecode(source) }
    } catch (e) {
      if (attempt >= 2 || !(e instanceof PosecodeError)) throw e
      prompt = `Motion to perform: ${description}\n\nYour previous Posecode:\n\`\`\`posecode\n${source}\`\`\`\nThe parser rejected it:\n${e.message}\nFix these errors and reply with the corrected document only.`
    }
  }
}
