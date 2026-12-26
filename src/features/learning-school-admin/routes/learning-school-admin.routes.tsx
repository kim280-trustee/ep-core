/* eslint-disable react-refresh/only-export-components -- Route config modules intentionally define lazy page components and export route objects. */
import { lazy, type ReactNode } from "react";
import type { RouteObject } from "react-router-dom";
import { NavLink } from "react-router-dom";
import { BarChart3, CalendarDays, ClipboardCheck, GraduationCap, LayoutDashboard, Megaphone, Users } from "lucide-react";
import { LearningRoleRoute } from "@/core/auth";
import { LearningWorkspaceShell } from "@/features/learning-shared/components/LearningWorkspaceShell";
import { LearningLanguageProvider, useTranslation } from "@/core/i18n/useTranslation";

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

type SchoolAdminNavigationItem = { to: string; labelKey: string; icon: typeof LayoutDashboard; end?: boolean };

const adminItems: SchoolAdminNavigationItem[] = [
  { to: "/school-admin", labelKey: "schoolNavigation.overview", icon: LayoutDashboard, end: true },
  { to: "/school-admin/analytics", labelKey: "schoolNavigation.analytics", icon: BarChart3 },
  { to: "/school-admin/admissions", labelKey: "schoolNavigation.admissions", icon: GraduationCap },
  { to: "/school-admin/parents", labelKey: "schoolNavigation.parentLinks", icon: Users },
  { to: "/student/invite", labelKey: "schoolNavigation.inviteStudent", icon: Users },
  { to: "/school-admin/staff", labelKey: "schoolNavigation.staff", icon: Users },
  { to: "/school-admin/timetable", labelKey: "schoolNavigation.timetable", icon: CalendarDays },
  { to: "/school-admin/attendance-report", labelKey: "schoolNavigation.attendance", icon: ClipboardCheck },
  { to: "/school-admin/announcements", labelKey: "schoolNavigation.announcements", icon: Megaphone },
  { to: "/school-admin/teacher-leave", labelKey: "schoolNavigation.teacherLeave", icon: CalendarDays },
];

function SchoolAdminNavigation() {
  const { t } = useTranslation();
  return (
    <nav className="space-y-1" aria-label={t("learningShell.schoolAdminNavigation")}>
      {adminItems.map(({ to, labelKey, icon: Icon, end }) => (
        <NavLink key={to} to={to} end={end} className={({ isActive }) => [
          "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
          isActive ? "bg-slate-900 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950",
        ].join(" ")}>
          <Icon size={18} />{t(labelKey)}
        </NavLink>
      ))}
    </nav>
  );
}

function SchoolAdminPortal({ children }: { children: ReactNode }) {
  return (
    <LearningLanguageProvider scope="school-admin">
      <LearningRoleRoute role="school-admin">
        <LearningWorkspaceShell role="school-admin" navigation={<SchoolAdminNavigation />}>
          {children}
        </LearningWorkspaceShell>
      </LearningRoleRoute>
    </LearningLanguageProvider>
  );
}

export const learningSchoolAdminRoutes: RouteObject[] = [
  { path: "school-admin", element: <SchoolAdminPortal><SchoolAdministrationPage /></SchoolAdminPortal> },
  { path: "school-admin/analytics", element: <SchoolAdminPortal><SchoolAnalyticsPage /></SchoolAdminPortal> },
  { path: "school-admin/parents", element: <SchoolAdminPortal><SchoolParentLinksPage /></SchoolAdminPortal> },
  { path: "school-admin/admissions", element: <SchoolAdminPortal><SchoolStudentAdmissionsPage /></SchoolAdminPortal> },
  // Invitation acceptance must be reachable by a newly authenticated student
  // before an E&P profile or class membership exists.
  { path: "student/invite", element: <LearningLanguageProvider scope="school-admin"><StudentInvitationPage /></LearningLanguageProvider> },
  { path: "school-admin/timetable", element: <SchoolAdminPortal><SchoolTimetablePage /></SchoolAdminPortal> },
  { path: "school-admin/staff", element: <SchoolAdminPortal><SchoolStaffAdministrationPage /></SchoolAdminPortal> },
  { path: "school-admin/attendance-report", element: <SchoolAdminPortal><SchoolAttendanceReportPage /></SchoolAdminPortal> },
  { path: "school-admin/announcements", element: <SchoolAdminPortal><SchoolAnnouncementsPage /></SchoolAdminPortal> },
  { path: "school-admin/teacher-leave", element: <SchoolAdminPortal><SchoolTeacherLeaveManagementPage /></SchoolAdminPortal> },
];
