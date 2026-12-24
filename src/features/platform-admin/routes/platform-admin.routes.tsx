import type { RouteObject } from "react-router-dom";
import { lazy } from "react";
import { ProtectedRoute } from "@/core/auth";

const PlatformAdminPage = lazy(() => import("../pages/PlatformAdminPage"));

export const platformAdminRoutes: RouteObject[] = [
  {
    path: "/platform-admin",
    element: <ProtectedRoute><PlatformAdminPage /></ProtectedRoute>,
  },
];
