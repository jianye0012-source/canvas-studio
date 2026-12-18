import { useRef, useState } from 'react'

import { lang, setLang, t, type Lang } from '../platform/i18n'
import { IconCheck, IconGlobe } from './icons'
import { Popover } from './Popover'

const LANGS: Lang[] = ['zh', 'en']

export function LanguageChoices() {
  return (
    <>
      <div className="cr-menu-title">{t('lang.title')}</div>
      {LANGS.map((value) => (
        <button key={value} className={lang === value ? 'is-active' : ''} onClick={() => value !== lang && setLang(value)}>
          <span>{t(`lang.${value}`)}</span>{lang === value && <IconCheck />}
        </button>
      ))}
    </>
  )
}

export function LanguageSeg() {
  return (
    <>
      <div className="cr-menu-title">{t('lang.title')}</div>
      <div className="cr-menu-seg" role="radiogroup" aria-label={t('lang.title')}>
        {LANGS.map((value) => (
          <button key={value} role="radio" aria-checked={lang === value} className={lang === value ? 'is-active' : ''} onClick={() => value !== lang && setLang(value)}>{t(`lang.${value}`)}</button>
        ))}
      </div>
    </>
  )
}

export function LanguageNav() {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <button ref={ref} className={`cr-home-nav cr-home-lang${open ? ' is-active' : ''}`} onClick={() => setOpen(!open)}>
        <IconGlobe size={18} />{t('lang.title')}<span className="cr-home-lang-cur">{t(`lang.${lang}`)}</span>
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-zoom-menu">
        <LanguageChoices />
      </Popover>
    </>
  )
}
