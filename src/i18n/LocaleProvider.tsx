/** Locale context + react-intl provider. English is the default and comes from
 *  each call site's `defaultMessage`, so the `en` locale runs with an empty
 *  catalog and we silence the resulting MISSING_TRANSLATION noise. French is the
 *  one authored translation. Locale is persisted to localStorage.
 */
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react'
import { IntlProvider } from 'react-intl'
import { fr } from './messages.fr'

export type Locale = 'fr' | 'en'

const STORAGE_KEY = 'stackbill-locale'

interface LocaleContextValue {
  locale: Locale
  setLocale: (l: Locale) => void
}

const LocaleContext = createContext<LocaleContextValue>({ locale: 'en', setLocale: () => {} })

export function useLocale() {
  return useContext(LocaleContext)
}

function onError(err: { code?: string }) {
  if (err.code === 'MISSING_TRANSLATION') return
  console.error(err)
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('en')

  // Hydrate the saved locale after mount (default 'en' renders identically on SSR/CSR).
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved === 'en' || saved === 'fr') setLocaleState(saved)
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  function setLocale(l: Locale) {
    setLocaleState(l)
    try {
      localStorage.setItem(STORAGE_KEY, l)
    } catch {
      /* ignore */
    }
  }

  return (
    <LocaleContext.Provider value={{ locale, setLocale }}>
      <IntlProvider locale={locale} defaultLocale="en" messages={locale === 'fr' ? fr : {}} onError={onError}>
        {children}
      </IntlProvider>
    </LocaleContext.Provider>
  )
}
