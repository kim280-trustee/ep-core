/* eslint-disable react-refresh/only-export-components -- Route config modules intentionally define lazy page components and export route objects. */
import type { RouteObject } from "react-router-dom";
import { LearningRoleRoute, ProtectedRoute } from "@/core/auth";
import ParentLayout from "../layouts/ParentLayout";

import { lazy } from "react";

const ParentProgressPage = lazy(() => import("../pages/ParentProgressPage"));
const ParentInvitationPage = lazy(() => import("../pages/ParentInvitationPage"));
const ParentAnnouncementsPage = lazy(() => import("../pages/ParentAnnouncementsPage"));

export const learningParentRoutes: RouteObject[] = [
  {
    path: "parent/invite",
    element: (
      <ProtectedRoute>
        <ParentInvitationPage />
      </ProtectedRoute>
    ),
  },
  {
    path: "parent",
    element: (
      <LearningRoleRoute role="parent">
        <ParentLayout />
      </LearningRoleRoute>
    ),
    children: [
      { index: true, element: <ParentProgressPage /> },
      { path: "announcements", element: <ParentAnnouncementsPage /> },
    ],
  },
];
