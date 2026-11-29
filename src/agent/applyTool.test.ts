import { describe, expect, it } from 'vitest'

import canvas from '../../server/agent/tools/canvas.ts?raw'
import { AGENT_TOOLS } from '../tools/ops'

const listed = [...canvas.match(/TOOLS_ENUM = \[([^\]]*)\]/)![1].matchAll(/'(\w+)'/g)].map((m) => m[1])
const doc = canvas.slice(canvas.indexOf("'apply_tool': tool("), canvas.indexOf("'create_script': tool("))

describe('apply_tool', () => {
  it('offers exactly the registered agent tools', () => {
    expect([...listed].sort()).toEqual(Object.keys(AGENT_TOOLS).sort())
  })

  it.each(listed)('describes %s', (name) => {
    expect(doc).toMatch(new RegExp(`\\b${name}\\b`))
  })
})
