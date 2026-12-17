import { createContext, useCallback, useContext, useSyncExternalStore, type ReactNode } from "react";
import {
  translate,
  setLanguage,
  getLanguage,
  subscribeToLanguage,
  type Language,
  type LanguageScope,
} from "./i18n";

const LanguageScopeContext = createContext<LanguageScope>("student");

export function LearningLanguageProvider({
  scope,
  children,
}: {
  scope: LanguageScope;
  children: ReactNode;
}) {
  return (
    <LanguageScopeContext.Provider value={scope}>
      {children}
    </LanguageScopeContext.Provider>
  );
}

export function useTranslation() {
  const scope = useContext(LanguageScopeContext);
  const language = useSyncExternalStore(
    subscribeToLanguage,
    () => getLanguage(scope),
    () => getLanguage(scope),
  );
  const t = useCallback((key: string) => translate(key, scope), [scope]);
  const changeLanguage = useCallback((next: Language) => setLanguage(next, scope), [scope]);

  return { t, language, scope, changeLanguage };
}
