/* eslint-disable react-refresh/only-export-components -- Route config modules intentionally define lazy page components and export route objects. */
import type { RouteObject } from "react-router-dom";
import { ProtectedRoute } from "@/core/auth";
import { LearningLanguageProvider } from "@/core/i18n/useTranslation";

import { lazy } from "react";

const LearningNotificationsPage = lazy(() => import("../pages/LearningNotificationsPage"));

export const learningNotificationsRoutes: RouteObject[] = [
  {
    path: "notifications",
    element: (
      <LearningLanguageProvider>
        <ProtectedRoute>
          <LearningNotificationsPage />
        </ProtectedRoute>
      </LearningLanguageProvider>
    ),
  },
];
