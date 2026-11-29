import { afterEach, describe, expect, it, vi } from 'vitest'

import { project, serveReel } from '../__tests__/reelApi'
import { duplicateProject, fitName, listProjects, listTrash, loadProject, projectChannel, renameProject, SaveConflict, saveProject, setCover, TRASH_DAYS, NAME_MAX } from './projects'
import type { Project } from './store'

const DAY = 86400000

const canvas = (name: string): Project => ({ name, nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 } })

afterEach(() => vi.mocked(fetch).mockReset())

describe('project client', () => {
  it('saves against the revision it started from and returns the new one', async () => {
    const reel = serveReel()
    expect(await saveProject('p1', canvas('One'), 0)).toBe(1)
    expect(await saveProject('p1', canvas('Two'), 1)).toBe(2)
    expect(reel.requests.at(-1)).toEqual({ method: 'PUT', path: '/api/comfyreel/projects/p1', body: { project: canvas('Two'), base: 1 } })
    expect((await loadProject('p1'))).toMatchObject({ name: 'Two', rev: 2 })
  })

  it('reports a stale revision as a conflict and other failures as errors', async () => {
    serveReel({ projects: { p1: project(canvas('One'), 4) } })
    await expect(saveProject('p1', canvas('Old'), 3)).rejects.toBeInstanceOf(SaveConflict)
    vi.mocked(fetch).mockResolvedValue(new Response('', { status: 500 }))
    const failed = saveProject('p1', canvas('Old'), 4)
    await expect(failed).rejects.toThrow('save p1 failed: 500')
    await expect(failed).rejects.not.toBeInstanceOf(SaveConflict)
  })

  it('lists live projects and empties trash older than the limit', async () => {
    const now = Date.now()
    const reel = serveReel({
      projects: {
        live: project(canvas('Live')),
        recent: project(canvas('Recent'), 0, { trashed: now - DAY }),
        old: project(canvas('Old'), 0, { trashed: now - (TRASH_DAYS + 1) * DAY }),
      },
    })
    expect((await listProjects()).map((p) => p.id)).toEqual(['live'])
    expect((await listTrash()).map((p) => p.id)).toEqual(['recent'])
    expect(Object.keys(reel.projects)).toEqual(['live', 'recent'])
  })

  it('renames on the server and tells open tabs the new revision', async () => {
    const reel = serveReel({ projects: { p1: project(canvas('One'), 3) } })
    const tab = projectChannel('p1')
    const heard = new Promise((resolve) => { tab.onmessage = (e: MessageEvent) => resolve(e.data) })
    await renameProject('p1', 'Renamed')
    expect(await heard).toEqual({ rev: 4 })
    tab.close()
    expect(reel.projects.p1.data).toMatchObject({ name: 'Renamed', rev: 4 })
  })

  it('duplicates with a name built from the original', async () => {
    const reel = serveReel({ projects: { p1: project(canvas('One'), 2) } })
    const copy = await duplicateProject('p1', async (name) => `${name} copy`)
    expect(copy).toEqual({ id: 'copy-1', name: 'One copy' })
    expect(reel.projects['copy-1'].data.name).toBe('One copy')
    expect(await duplicateProject('nope', (name) => name)).toBeNull()
  })

  it('sets and resets a custom cover', async () => {
    const reel = serveReel({ projects: { p1: project(canvas('One')) } })
    await setCover('p1', '/mine.png')
    expect(reel.projects.p1).toMatchObject({ cover: '/mine.png', customCover: true })
    await setCover('p1', null)
    expect(reel.requests.at(-1)).toMatchObject({ method: 'PATCH', body: { cover: null } })
  })
})

describe('copy names', () => {
  it('cuts the base name so a copy stays within the name limit', () => {
    const long = '咖啡馆里的女生在雨夜里慢慢走回家的故事'
    const name = fitName(long, (base) => `${base} - 副本`)
    expect(Array.from(name).length).toBeLessThanOrEqual(NAME_MAX)
    expect(name.endsWith(' - 副本')).toBe(true)
    expect(fitName('短名', (base) => `${base} - 副本`)).toBe('短名 - 副本')
  })
})
