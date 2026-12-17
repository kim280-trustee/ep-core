import { createContext, createElement, useContext, useEffect, useMemo, useCallback, useSyncExternalStore, type ReactNode } from "react";
import {
  translate, setLanguage, getLanguage, subscribeToLanguage,
  getActiveLanguageScope, setActiveLanguageScope,
  type Language, type LearningLanguageScope,
} from "./i18n";

const LanguageScopeContext = createContext<LearningLanguageScope>("account");

export function LearningLanguageProvider({ scope, children }: { scope?: LearningLanguageScope; children: ReactNode }) {
  const resolvedScope = useMemo(() => scope ?? getActiveLanguageScope(), [scope]);
  useEffect(() => { if (scope) setActiveLanguageScope(scope); }, [scope]);
  return createElement(LanguageScopeContext.Provider, { value: resolvedScope }, children);
}

export function useTranslation(scopeOverride?: LearningLanguageScope) {
  const contextScope = useContext(LanguageScopeContext);
  const scope = scopeOverride ?? contextScope;
  const language = useSyncExternalStore(
    (listener) => subscribeToLanguage(listener, scope),
    () => getLanguage(scope),
    () => "en",
  );
  const changeLanguage = useCallback((next: Language) => setLanguage(next, scope), [scope]);
  const t = useCallback((key: string) => translate(key, scope), [scope]);
  return { t, language, changeLanguage };
}
