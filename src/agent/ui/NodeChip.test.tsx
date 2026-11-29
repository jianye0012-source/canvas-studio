import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'

import { node } from '../../__tests__/graph'
import { useReel } from '../../canvas/store'
import { Markdown } from '../../ui/Markdown'
import { nodeChips } from './NodeChip'

describe('node ids in agent replies', () => {
  it('shows a known node id as a chip with its name and leaves unknown ids as text', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    useReel.setState({ nodes: [{ ...node('image', { name: '咖啡馆女生' }), id: 'i-ec81a51ca652' }], edges: [] })
    const host = document.createElement('div')
    const root = createRoot(host)
    await act(async () => root.render(<Markdown text={'已生成 i-ec81a51ca652 和 `i-000000000000`。'} rich={nodeChips} />))
    expect(host.querySelector('.cr-node-chip')?.textContent).toBe('咖啡馆女生')
    expect(host.textContent).toContain('i-000000000000')
    expect(host.textContent).not.toContain('i-ec81a51ca652')
    act(() => root.unmount())
  })
})
