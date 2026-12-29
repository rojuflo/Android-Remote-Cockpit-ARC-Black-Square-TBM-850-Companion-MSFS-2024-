import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type UiLang = 'fr' | 'en';

const LANG_STORAGE_KEY = 'tbm850_ui_lang';

export function getStoredLang(): UiLang {
  try {
    return localStorage.getItem(LANG_STORAGE_KEY) === 'en' ? 'en' : 'fr';
  } catch {
    return 'fr';
  }
}

export function trLang(lang: UiLang, fr: string, en: string): string {
  return lang === 'en' ? en : fr;
}

interface LanguageContextValue {
  lang: UiLang;
  setLang: (lang: UiLang) => void;
  toggleLang: () => void;
  tr: (fr: string, en: string) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'fr',
  setLang: () => {},
  toggleLang: () => {},
  tr: (fr) => fr,
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<UiLang>(getStoredLang);

  useEffect(() => {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  const setLang = useCallback((next: UiLang) => {
    setLangState(next);
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => (prev === 'fr' ? 'en' : 'fr'));
  }, []);

  const tr = useCallback(
    (fr: string, en: string) => (lang === 'en' ? en : fr),
    [lang]
  );

  const value = useMemo(
    () => ({ lang, setLang, toggleLang, tr }),
    [lang, setLang, toggleLang, tr]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
