import { ask } from '../platform/llm'
import { fill } from '../platform/prompt'
import attachment from './prompts/attachment.md?raw'

export interface Attachment { kind: 'file' | 'link'; name: string; text?: string }

export const DOC_TYPES = ['pdf', 'docx', 'txt', 'md']
export const DOC_MAX_MB = 20
const TEXT_MAX = 20000

const SYSTEM = fill(attachment)

export const extOf = (name: string) => name.split('.').pop()!.toLowerCase()

async function pdfText(data: ArrayBuffer): Promise<string> {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const doc = await pdfjs.getDocument({ data }).promise
  const pages = []
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent()
    pages.push(content.items.map((it) => ('str' in it ? `${it.str}${it.hasEOL ? '\n' : ' '}` : '')).join('').trim())
  }
  return pages.join('\n')
}

export async function readDocument(file: File, paragraphs = false): Promise<string> {
  const ext = extOf(file.name)
  const text = ext === 'pdf'
    ? await pdfText(await file.arrayBuffer())
    : ext === 'docx'
      ? (await (await import('mammoth')).extractRawText({ arrayBuffer: await file.arrayBuffer() })).value
      : await file.text()
  const tidy = paragraphs ? text.replace(/\r\n/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n') : text.replace(/\s+\n/g, '\n')
  return tidy.trim().slice(0, TEXT_MAX)
}

export function httpLink(value: string): string | null {
  try {
    const url = new URL(value.trim())
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

export function attachedPrompt(prompt: string, a: Attachment): Promise<string> {
  const material = a.kind === 'link' ? `Product link: ${a.name}` : `Attached document "${a.name}":\n${a.text}`
  return ask(`${prompt}\n\n${material}`, SYSTEM)
}
