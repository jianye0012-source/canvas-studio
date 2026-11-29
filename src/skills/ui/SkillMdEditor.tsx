import { EditorContent, useEditor } from '@tiptap/react'
import { Placeholder } from '@tiptap/extensions'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from 'tiptap-markdown'

interface Props { value: string; placeholder: string; onChange: (markdown: string) => void }

export default function SkillMdEditor({ value, placeholder, onChange }: Props) {
  const editor = useEditor({
    extensions: [StarterKit.configure({ link: false }), Placeholder.configure({ placeholder }), Markdown.configure({ html: false, breaks: true })],
    content: value,
    onUpdate: ({ editor: e }) => onChange((e.storage as unknown as { markdown: { getMarkdown: () => string } }).markdown.getMarkdown()),
  })
  return <EditorContent editor={editor} className="cr-skill-wysiwyg" />
}
