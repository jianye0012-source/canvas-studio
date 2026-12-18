import { afterEach, describe, expect, it, vi } from 'vitest'

import { project, serveReel } from '../__tests__/reelApi'
import { parseProject } from './parse'
import { loadProject } from './projects'
import { currentOutput, GROUP_Z, type Project, type ReelNode } from './store'
import malformed from './fixtures/malformed.json'

const REAL = import.meta.glob<object>('./fixtures/real-*.json', { eager: true, import: 'default' })

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v))
const byId = (p: Project, id: string) => p.nodes.find((n) => n.id === id)!
const lowered = (p: Project) => p.nodes.map((n) => (n.type === 'group' ? { ...n, zIndex: GROUP_Z } : n))
const shown = (p: Project) => Object.fromEntries(p.nodes.map((n) => [n.id, currentOutput(n)]))

afterEach(() => vi.mocked(fetch).mockReset())

describe('parseProject', () => {
  it.each(Object.entries(REAL))('opens %s unchanged', (_, raw) => {
    const p = parseProject(copy(raw))
    expect(p).toEqual({ ...copy(raw), nodes: lowered(copy(raw) as Project) })
    expect(shown(p)).toEqual(shown(raw as Project))
  })

  it.each(Object.entries({ ...REAL, malformed }))('is idempotent for %s', (_, raw) => {
    const once = parseProject(copy(raw))
    expect(parseProject(copy(once))).toEqual(once)
  })

  it('fills missing and malformed fields instead of failing', () => {
    const p = parseProject(copy(malformed))
    expect(p.name).toBe('')
    expect(p.viewport).toEqual({ x: 0, y: 0, zoom: 1 })
    expect(p.nodes.map((n) => n.id)).toEqual(['i-c1', 'v-c2', 't-c3', 'n-3'])
    const image = byId(p, 'i-c1') as ReelNode
    expect(image.position).toEqual({ x: 10, y: 0 })
    expect(image.data).toMatchObject({ name: 'No settings', prompt: '', outputs: ['/api/view?filename=a.png&type=output'], current: 0, job: null, error: '' })
    expect(image.data.settings).toEqual({ ratio: '16:9', quality: 'standard', resolution: '2K', count: 1 })
    expect(byId(p, 'v-c2').data).toMatchObject({ job: null, current: 0, outputs: [], settings: { ratio: '16:9', resolution: '720p' } })
    expect(byId(p, 'n-3')).toMatchObject({ type: 'memo', data: { text: '42' } })
    expect(p.edges).toEqual([{ id: 'e-i-c1-v-c2', source: 'i-c1', target: 'v-c2' }])
  })
})

describe('loadProject', () => {
  it('reads a stored project', async () => {
    const real = Object.values(REAL)[0] as Project
    serveReel({ projects: { p: project(copy(real)) } })
    expect((await loadProject('p'))!.nodes).toEqual(lowered(real))
  })

  it('returns null for a missing project', async () => {
    serveReel()
    expect(await loadProject('nope')).toBeNull()
  })
})

describe('group stacking', () => {
  it('puts every loaded group below the other nodes so links to its members stay under nodes', () => {
    const p = parseProject({ nodes: [{ id: 'g', type: 'group', position: { x: 0, y: 0 }, data: {} }, { id: 'a', type: 'image', parentId: 'g', position: { x: 0, y: 0 }, data: {} }], edges: [] })
    expect(p.nodes.map((n) => n.zIndex)).toEqual([GROUP_Z, undefined])
  })
})
