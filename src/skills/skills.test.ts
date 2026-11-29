import { afterEach, describe, expect, it, vi } from 'vitest'

import { deleteSkill, loadSkills, saveSkill, saveSkillFolder, useSkills } from './skills'

type Stored = { id: string; folder: boolean; files: Record<string, string> }

function serveSkills(skills: Stored[]) {
  vi.mocked(fetch).mockImplementation(async (input: string | URL | Request, init?: RequestInit) => {
    const path = new URL(input as string, location.origin).pathname
    if (path.startsWith('/api/comfyreel/prefs/')) return Response.json({ value: null })
    const id = decodeURIComponent(path.split('/')[4] ?? '')
    if (init?.method === 'PUT') {
      const at = skills.findIndex((s) => s.id === id)
      const row = { id, ...JSON.parse(init.body as string) as Omit<Stored, 'id'> }
      if (at >= 0) skills[at] = row
      else skills.push(row)
    }
    if (init?.method === 'DELETE') skills.splice(skills.findIndex((s) => s.id === id), 1)
    return Response.json({ skills })
  })
  return skills
}

afterEach(() => vi.mocked(fetch).mockReset())

describe('my skills', () => {
  it('loads single-file and folder skills from the skill routes', async () => {
    serveSkills([
      { id: 'one', folder: false, files: { 'SKILL.md': '---\nname: One\n---\n\nDo one.' } },
      { id: 'kit', folder: true, files: { 'SKILL.md': '---\nname: Kit\n---\n\nSteps.', 'refs/look.md': 'warm' } },
    ])
    await loadSkills()
    expect(useSkills.getState().mine).toEqual([
      { ref: 'user:one', id: 'one', builtin: false, folder: false, files: [], meta: { name: 'One' }, body: 'Do one.' },
      { ref: 'user:kit', id: 'kit', builtin: false, folder: true, files: [{ path: 'refs/look.md', content: 'warm' }], meta: { name: 'Kit' }, body: 'Steps.' },
    ])
  })

  it('saves a skill, turns it into a folder skill and deletes it', async () => {
    const stored = serveSkills([])
    expect(await saveSkill(null, 'Beat Cut', 'cut on the beat', 'Steps.')).toBe('user:beat-cut')
    expect(stored).toEqual([{ id: 'beat-cut', folder: false, files: { 'SKILL.md': expect.stringContaining('name: Beat Cut') } }])
    const form = { name: 'Beat Cut', description: 'cut', use_scenario: '', how_to_use: '', output: '', type: 'video' as const }
    await saveSkillFolder('beat-cut', form, [{ path: 'SKILL.md', content: 'Steps.' }, { path: 'refs/a.md', content: 'A' }])
    expect(stored[0]).toMatchObject({ folder: true, files: { 'refs/a.md': 'A' } })
    expect(useSkills.getState().mine[0].files).toEqual([{ path: 'refs/a.md', content: 'A' }])
    await deleteSkill('beat-cut')
    expect(stored).toEqual([])
    expect(useSkills.getState().mine).toEqual([])
  })
})
