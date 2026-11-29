import { beforeEach, describe, expect, it, vi } from 'vitest'

const asked = vi.hoisted(() => [] as string[])
vi.mock('../platform/llm', async (load) => ({
  ...(await load<typeof import('../platform/llm')>()),
  ask: async (prompt: string) => { asked.push(prompt); return 'Rewritten.' },
}))

import { node } from '../__tests__/graph'
import { useReel } from '../canvas/store'
import { baseName, halfBudget, importInto, INSTRUCTIONS, isDocument, joined, placeDocuments, rewriteText, TEXT_LIMIT } from './textDocs'

beforeEach(() => { useReel.setState({ nodes: [], edges: [] }); asked.length = 0 })

const file = (name: string, text: string) => new File([text], name, { type: 'text/plain' })

describe('text documents', () => {
  it('knows the document types it reads', () => {
    expect(['a.docx', 'b.PDF', 'c.md', 'd.markdown', 'e.txt'].map((n) => isDocument(file(n, '')))).toEqual([true, true, true, true, true])
    expect(isDocument(file('f.png', ''))).toBe(false)
    expect(baseName('story.final.md')).toBe('story.final')
  })

  it('appends to existing text and fills an empty node', () => {
    expect(joined('', 'b')).toBe('b')
    expect(joined('a\n', 'b')).toBe('a\n\nb')
  })

  it('imports a file into a text node, names it, and reports a cut', async () => {
    const target = node('text', { name: 'Text 1' })
    useReel.setState({ nodes: [target] })
    expect(await importInto(target.id, file('outline.md', '# Act one\n\nA storm.'))).toBe(false)
    expect(useReel.getState().nodes[0].data).toMatchObject({ text: '# Act one\n\nA storm.', name: 'outline' })
    expect(await importInto(target.id, file('long.txt', 'x'.repeat(TEXT_LIMIT + 10)))).toBe(true)
    expect(useReel.getState().nodes[0].data.text.length).toBe('# Act one\n\nA storm.\n\n'.length + TEXT_LIMIT)
  })

  it('places dropped documents as text nodes', async () => {
    const ids = await placeDocuments([file('a.txt', 'one'), file('b.png', 'skip'), file('c.md', 'two')], { x: 10, y: 20 })
    expect(ids).toHaveLength(2)
    expect(useReel.getState().nodes.map((n) => [n.type, n.data.name, n.data.text])).toEqual([['text', 'a', 'one'], ['text', 'c', 'two']])
  })

  it('gives the shorter rewrite a budget of half the text', () => {
    expect(halfBudget('清晨的老街 还笼罩在薄雾里')).toContain('The text has 12 characters (not counting spaces); aim for about 6 and never more than 6.')
    expect(halfBudget('one two three four')).toContain('The text has 4 words; aim for about 2')
  })

  it('rewrites and keeps the original as a version', async () => {
    const target = node('text', { text: 'A long day.' })
    useReel.setState({ nodes: [target] })
    await rewriteText(target.id, 'shorter')
    expect(asked[0]).toContain(INSTRUCTIONS.shorter)
    expect(asked[0]).toContain('The text has 3 words; aim for about 2 and never more than 2.')
    expect(asked[0]).toContain('A long day.')
    expect(useReel.getState().nodes[0].data).toMatchObject({ text: 'Rewritten.', versions: ['A long day.', 'Rewritten.'] })
    await rewriteText(target.id, 'Make it rhyme')
    expect(asked[1].startsWith('Make it rhyme')).toBe(true)
  })
})
