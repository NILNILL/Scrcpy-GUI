import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { en, type Dictionary, type TranslationKey } from './en'
import { zhCN } from './zh-CN'
import { zhTW } from './zh-TW'
import type { LanguageSetting, ResolvedLanguage } from '@shared/types'

const dictionaries: Record<ResolvedLanguage, Dictionary> = {
  en,
  'zh-CN': zhCN,
  'zh-TW': zhTW
}

export function resolveLocaleFromSystem(systemLocale: string): ResolvedLanguage {
  const locale = (systemLocale || 'en').toLowerCase()
  if (locale.startsWith('zh')) {
    if (locale.includes('tw') || locale.includes('hk') || locale.includes('mo') || locale.includes('hant')) return 'zh-TW'
    return 'zh-CN'
  }
  return 'en'
}

export function resolveLocale(setting: LanguageSetting, systemLocale: string): ResolvedLanguage {
  if (setting === 'system') return resolveLocaleFromSystem(systemLocale)
  return setting
}

export const LANGUAGE_OPTIONS: { value: LanguageSetting; native: string; label: string }[] = [
  { value: 'system', native: 'Auto', label: 'Follow system' },
  { value: 'zh-CN', native: '简体中文', label: 'Simplified Chinese' },
  { value: 'zh-TW', native: '繁體中文', label: 'Traditional Chinese' },
  { value: 'en', native: 'English', label: 'English' }
]

interface I18nValue {
  locale: ResolvedLanguage
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string
}

const I18nContext = createContext<I18nValue | null>(null)

export function I18nProvider({ locale, children }: { locale: ResolvedLanguage; children: ReactNode }): React.JSX.Element {
  const value = useMemo<I18nValue>(() => {
    const dict = dictionaries[locale] ?? en
    return {
      locale,
      t: (key, vars) => {
        let text = dict[key] ?? en[key] ?? key
        if (vars) {
          for (const [name, val] of Object.entries(vars)) {
            text = text.split(`{${name}}`).join(String(val))
          }
        }
        return text
      }
    }
  }, [locale])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext)
  if (!value) throw new Error('useI18n must be used inside I18nProvider')
  return value
}

export type { TranslationKey }
