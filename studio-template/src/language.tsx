import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { traditional } from './labels';

type Language = 'en' | 'zh-Hant';
export type Label = keyof typeof traditional;

// For non-React helpers invoked from a browser event, e.g. opening the player tab.
export const textNow = (english: Label) =>
  document.documentElement.lang === 'zh-Hant' ? traditional[english] : english;
const key = 'studio:language';
const LanguageContext = createContext<{
  language: Language;
  setLanguage: (value: Language) => void;
  saved: boolean;
  ui: (english: Label) => string;
} | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, change] = useState<Language>(() => {
    try {
      return localStorage.getItem(key) === 'zh-Hant' ? 'zh-Hant' : 'en';
    } catch {
      return 'en';
    }
  });
  const [saved, remember] = useState(true);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  const value = useMemo(
    () => ({
      language,
      saved,
      ui: (english: Label) => (language === 'en' ? english : traditional[english]),
      setLanguage: (next: Language) => {
        change(next);
        try {
          localStorage.setItem(key, next);
          remember(true);
        } catch {
          remember(false);
        }
      },
    }),
    [language, saved],
  );
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw Error('Missing Studio language context');
  return value;
}
export const useText = () => useLanguage().ui;
