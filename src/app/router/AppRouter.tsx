import { Suspense } from "react";
import { useLocation, useRoutes } from "react-router-dom";
import { routes } from "./routes";
import { LearningLanguageSwitcher } from "@/core/i18n/LearningLanguageSwitcher";

export function AppRouter() {
  const element = useRoutes(routes);
  const { pathname } = useLocation();
  const isLearningRoute =
    pathname.startsWith("/learning") ||
    pathname.startsWith("/teacher") ||
    pathname.startsWith("/school-admin") ||
    pathname.startsWith("/student") ||
    pathname === "/parent/invite" ||
    pathname === "/parent/announcements" ||
    pathname === "/calendar" ||
    pathname.startsWith("/notifications") ||
    pathname.startsWith("/marketplace");

  return (
    <Suspense fallback={<div role="status" aria-live="polite">Loading page…</div>}>
      {isLearningRoute && <LearningLanguageSwitcher />}
      <div>{element}</div>
    </Suspense>
  );
}
