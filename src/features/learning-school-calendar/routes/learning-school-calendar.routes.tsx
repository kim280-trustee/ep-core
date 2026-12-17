import type { RouteObject } from "react-router-dom";
import { ProtectedRoute } from "@/core/auth";
import { LearningLanguageProvider } from "@/core/i18n/useTranslation";
import LearningSchoolCalendarPage from "../pages/LearningSchoolCalendarPage";

export const learningSchoolCalendarRoutes: RouteObject[] = [
  { path: "calendar", element: <LearningLanguageProvider><ProtectedRoute><LearningSchoolCalendarPage /></ProtectedRoute></LearningLanguageProvider> },
];
