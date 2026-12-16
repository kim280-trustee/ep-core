import { Suspense } from "react";
import { useLocation, useRoutes } from "react-router-dom";
import { useTranslation } from "@/core/i18n/useTranslation";
import { routes } from "./routes";

export function AppRouter() {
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
