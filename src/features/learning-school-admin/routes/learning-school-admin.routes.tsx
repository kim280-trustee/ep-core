/* eslint-disable react-refresh/only-export-components -- Route config modules intentionally define lazy page components and export route objects. */
import type { ReactNode } from "react";
import type { RouteObject } from "react-router-dom";
import { LearningRoleRoute } from "@/core/auth";
import { SchoolAdminPortal } from "../layouts/SchoolAdminPortal";

import { lazy } from "react";

const SchoolAdministrationPage = lazy(() => import("../pages/SchoolAdministrationPage"));
const SchoolAnalyticsPage = lazy(() => import("../pages/SchoolAnalyticsPage"));
const SchoolStudentAdmissionsPage = lazy(() => import("../pages/SchoolStudentAdmissionsPage"));
const StudentInvitationPage = lazy(() => import("../pages/StudentInvitationPage"));
const SchoolParentLinksPage = lazy(() => import("../pages/SchoolParentLinksPage"));
const SchoolTimetablePage = lazy(() => import("../pages/SchoolTimetablePage"));
const SchoolStaffAdministrationPage = lazy(() => import("../pages/SchoolStaffAdministrationPage"));
const SchoolAttendanceReportPage = lazy(() => import("../pages/SchoolAttendanceReportPage"));
const SchoolAnnouncementsPage = lazy(() => import("../pages/SchoolAnnouncementsPage"));
const SchoolTeacherLeaveManagementPage = lazy(() => import("../pages/SchoolTeacherLeaveManagementPage"));

function protectedSchoolAdminPage(page: ReactNode) {
  return (
    <LearningRoleRoute role="school-admin">
      <SchoolAdminPortal>{page}</SchoolAdminPortal>
    </LearningRoleRoute>
  );
}

export const learningSchoolAdminRoutes: RouteObject[] = [
  { path: "school-admin", element: protectedSchoolAdminPage(<SchoolAdministrationPage />) },
  { path: "school-admin/analytics", element: protectedSchoolAdminPage(<SchoolAnalyticsPage />) },
  { path: "school-admin/parents", element: protectedSchoolAdminPage(<SchoolParentLinksPage />) },
  { path: "school-admin/admissions", element: protectedSchoolAdminPage(<SchoolStudentAdmissionsPage />) },
  { path: "student/invite", element: protectedSchoolAdminPage(<StudentInvitationPage />) },
  { path: "school-admin/timetable", element: protectedSchoolAdminPage(<SchoolTimetablePage />) },
  { path: "school-admin/staff", element: protectedSchoolAdminPage(<SchoolStaffAdministrationPage />) },
  { path: "school-admin/attendance-report", element: protectedSchoolAdminPage(<SchoolAttendanceReportPage />) },
  { path: "school-admin/announcements", element: protectedSchoolAdminPage(<SchoolAnnouncementsPage />) },
  { path: "school-admin/teacher-leave", element: protectedSchoolAdminPage(<SchoolTeacherLeaveManagementPage />) },
];
