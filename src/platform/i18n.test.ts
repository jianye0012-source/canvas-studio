import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const KEY = 'comfyreel.lang'

const comfyLocale = (value: string | null) => vi.fn<() => Promise<Response>>(async () => (value === null ? new Response('', { status: 404 }) : Response.json(value)))

async function boot() {
  vi.resetModules()
  const i18n = await import('./i18n')
  await i18n.initLocale()
  return i18n
}

describe('initLocale', () => {
  const fetchBefore = globalThis.fetch
  beforeEach(() => localStorage.clear())
  afterEach(() => {
    vi.stubGlobal('fetch', fetchBefore)
    localStorage.clear()
  })

  it('uses the stored choice over the ComfyUI locale', async () => {
    localStorage.setItem(KEY, 'en')
    const fetch = comfyLocale('zh')
    vi.stubGlobal('fetch', fetch)
    const { lang, t } = await boot()
    expect(lang).toBe('en')
    expect(t('lang.title')).toBe('Language')
    expect(document.documentElement.lang).toBe('en')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('follows Comfy.Locale when nothing is stored', async () => {
    vi.stubGlobal('fetch', comfyLocale('zh'))
    const { lang, t } = await boot()
    expect(lang).toBe('zh')
    expect(t('lang.title')).toBe('语言')
    expect(document.documentElement.lang).toBe('zh-CN')
  })

  it('ignores an unknown stored value', async () => {
    localStorage.setItem(KEY, 'fr')
    vi.stubGlobal('fetch', comfyLocale('zh-CN'))
    expect((await boot()).lang).toBe('zh')
  })

  it('falls back to the browser language when storage throws', async () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    vi.stubGlobal('fetch', comfyLocale(null))
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('zh-TW')
    expect((await boot()).lang).toBe('zh')
    get.mockRestore()
    vi.restoreAllMocks()
  })
})

describe('setLang', () => {
  it('stores the choice and reloads the page', async () => {
    const reload = vi.fn<() => void>()
    vi.stubGlobal('location', { href: location.href, reload })
    const { setLang } = await import('./i18n')
    setLang('zh')
    expect(localStorage.getItem(KEY)).toBe('zh')
    expect(reload).toHaveBeenCalledOnce()
    vi.unstubAllGlobals()
    localStorage.clear()
  })
})
