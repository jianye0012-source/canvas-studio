import { describe, expect, it } from 'vitest'

import { newComposition, vec } from './model'
import { addCharacter, addProp, clearOfAll } from './ops'

describe('props added by hand', () => {
  it('are named after what they are, numbered only when repeated', () => {
    let c = newComposition('Camera')
    c = addProp(c, 'sofa')[0]
    c = addProp(c, 'sofa')[0]
    c = addProp(c, 'round_table')[0]
    expect(c.props.map((p) => p.label)).toEqual(['d3.prop.sofa', 'd3.propNumbered', 'd3.prop.round_table'])
  })

  it('go to a floor spot clear of people and other props', () => {
    let c = addCharacter(newComposition('Camera'), 'mannequin', vec())[0]
    const first = clearOfAll(c, vec())
    expect(Math.hypot(first.x, first.z)).toBeGreaterThanOrEqual(0.9)
    c = addProp(c, 'sofa', first)[0]
    const second = clearOfAll(c, vec())
    expect(Math.hypot(second.x - first.x, second.z - first.z)).toBeGreaterThanOrEqual(1.2)
  })
})
