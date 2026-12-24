import { createElement, lazy } from "react";
import type { RouteObject } from "react-router-dom";
import { ProtectedRoute } from "@/core/auth";

const PlatformAdminPage = lazy(() => import("../pages/PlatformAdminPage"));

export const platformAdminRoutes: RouteObject[] = [
  {
    path: "/platform-admin",
    element: createElement(
      ProtectedRoute,
      null,
      createElement(PlatformAdminPage),
    ),
  },
];
