/* eslint-disable react-refresh/only-export-components -- Route config modules intentionally define lazy page components and export route objects. */
import type { RouteObject } from "react-router-dom";
import { LearningRoleRoute } from "@/core/auth/LearningRoleRoute";
import ParentLayout from "../layouts/ParentLayout";

import { lazy } from "react";

const ParentProgressPage = lazy(() => import("../pages/ParentProgressPage"));
const ParentInvitationPage = lazy(() => import("../pages/ParentInvitationPage"));
const ParentAnnouncementsPage = lazy(() => import("../pages/ParentAnnouncementsPage"));

export const learningParentRoutes: RouteObject[] = [
  {
    path: "parent",
    element: (
      <LearningRoleRoute role="parent">
        <ParentLayout />
      </LearningRoleRoute>
    ),
    children: [
      { index: true, element: <ParentProgressPage /> },
      { path: "invite", element: <ParentInvitationPage /> },
      { path: "announcements", element: <ParentAnnouncementsPage /> },
    ],
  },
];
