const REVOKE_MS = 60_000

export function saveAs(href: string, name: string) {
  const a = document.createElement('a')
  a.href = href
  a.download = name
  a.click()
}

export const download = (src: string) => saveAs(src, new URL(src, location.origin).searchParams.get('filename') ?? 'download')

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  saveAs(url, name)
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_MS)
}
