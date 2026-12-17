import { Suspense, useEffect } from "react";
import { useLocation, useRoutes } from "react-router-dom";
import { LearningLanguageProvider, useTranslation } from "@/core/i18n/useTranslation";
import type { LanguageScope } from "@/core/i18n/i18n";
import { routes } from "./routes";

function resolvePortalScope(pathname: string): LanguageScope {
  if (pathname.startsWith("/parent")) return "parent";
  if (pathname.startsWith("/teacher")) return "teacher";
  if (pathname.startsWith("/school-admin") || pathname === "/student/invite") return "school-admin";
  if (pathname === "/learning" || pathname.startsWith("/learning/") || pathname === "/student") return "student";
  if (typeof window !== "undefined") {
    const saved = window.sessionStorage.getItem("ep-learning-active-portal");
    if (saved === "parent" || saved === "teacher" || saved === "school-admin" || saved === "student") return saved;
  }
  return "student";
}

export function AppRouter() {
  const location = useLocation();
  const scope = resolvePortalScope(location.pathname);
  useEffect(() => {
    const isPortalPath = location.pathname.startsWith("/parent")
      || location.pathname.startsWith("/teacher")
      || location.pathname.startsWith("/school-admin")
      || location.pathname.startsWith("/learning/")
      || location.pathname === "/learning"
      || location.pathname === "/student/invite";
    if (isPortalPath) window.sessionStorage.setItem("ep-learning-active-portal", scope);
  }, [location.pathname, scope]);

  return <LearningLanguageProvider scope={scope}><AppRouterContent /></LearningLanguageProvider>;
}

function AppRouterContent() {
  const element = useRoutes(routes);
  const location = useLocation();
  const { t } = useTranslation();
  const isLearningInterface =
    location.pathname === "/login" ||
    location.pathname === "/learning" ||
    location.pathname.startsWith("/learning/") ||
    location.pathname.startsWith("/teacher") ||
    location.pathname.startsWith("/parent") ||
    location.pathname.startsWith("/school-admin");

  return (
    <Suspense fallback={<div role="status" aria-live="polite">{isLearningInterface ? t("learningShell.loadingPage") : "Loading page…"}</div>}>
      <div>{element}</div>
    </Suspense>
  );
}
