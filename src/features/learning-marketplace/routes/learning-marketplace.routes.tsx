/* eslint-disable react-refresh/only-export-components -- Route config modules intentionally define lazy page components and export route objects. */
import type { RouteObject } from "react-router-dom";
import { ProtectedRoute } from "@/core/auth";
import { LearningLanguageProvider } from "@/core/i18n/useTranslation";
import { lazy } from "react";

const LearningMarketplacePage = lazy(() => import("../pages/LearningMarketplacePage"));

export const learningMarketplaceRoutes: RouteObject[] = [{ path: "marketplace", element: <LearningLanguageProvider><ProtectedRoute><LearningMarketplacePage /></ProtectedRoute></LearningLanguageProvider> }];
