import type { DirectorEngine } from './engine'
import type { Composition } from './model'
import { MotionDriver } from './motion'
import { sampleComposition, type SampledCharacter } from './timeline'

const playbacks = new WeakMap<DirectorEngine, Playback>()

export class Playback {
  readonly motions = new MotionDriver()
  private last: Composition | null = null
  private moving = new Set<string>()

  private constructor(readonly engine: DirectorEngine) {
    engine.sampler = (c, t) => (this.last = sampleComposition(c, t))
    void this.motions.load()
  }

  static of(engine: DirectorEngine): Playback {
    let p = playbacks.get(engine)
    if (!p) playbacks.set(engine, (p = new Playback(engine)))
    return p
  }

  seek(time: number) {
    this.engine.sampleAt(time)
    if (!this.last) return
    const characters = this.last.characters as SampledCharacter[]
    const animated = this.motions.apply((id) => this.engine.objectOf(id), characters)
    for (const ch of characters) {
      if (animated.has(ch.id)) this.moving.add(ch.id)
      else if (this.moving.delete(ch.id)) this.engine.setPose(ch.id, ch.jointAngles)
    }
  }
}
