import { BookOpen, BookOpenCheck, FileQuestion, FileText, Languages, LayoutDashboard, PlusCircle, GraduationCap, Sparkles, Bell, Target, CalendarDays } from "lucide-react";
import { Navigate, NavLink, Outlet } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ProtectedRoute, useAuth } from "@/core/auth";
import { learningTeacherService } from "../services/learning-teacher.service";
import { useTranslation } from "@/core/i18n/useTranslation";
import { LearningWorkspaceShell } from "@/features/learning-shared/components/LearningWorkspaceShell";

const navigationGroups: Array<{ labelKey: string | null; items: Array<{ to: string; labelKey: string; icon: typeof LayoutDashboard; end?: boolean }> }> = [
  { labelKey: null, items: [{ to: "/teacher", labelKey: "learning.navigation.dashboard", icon: LayoutDashboard, end: true }] },
  {
    labelKey: "learning.navigation.teaching",
    items: [
      { to: "/teacher/content", labelKey: "learning.navigation.contentLibrary", icon: FileText },
      { to: "/teacher/lesson-plans", labelKey: "learning.navigation.lessonPlanning", icon: BookOpenCheck },
      { to: "/teacher/vocabulary", labelKey: "learning.navigation.vocabulary", icon: Languages },
      { to: "/calendar", labelKey: "learning.navigation.schoolCalendar", icon: CalendarDays },
      { to: "/teacher/vocabulary/assignments/new", labelKey: "learning.navigation.vocabularyAssignment", icon: BookOpenCheck },
      { to: "/notifications", labelKey: "learning.navigation.notifications", icon: Bell },
      { to: "/marketplace", labelKey: "learning.navigation.extraClasses", icon: GraduationCap },
      { to: "/teacher/authoring", labelKey: "learning.navigation.authoring", icon: BookOpen },
      { to: "/teacher/ai-assistant", labelKey: "learning.navigation.aiAssistant", icon: Sparkles },
      { to: "/teacher/interventions", labelKey: "learning.navigation.studentSupport", icon: Target },
      { to: "/teacher/question-bank", labelKey: "learning.navigation.questionBank", icon: FileQuestion },
    ],
  },
  { labelKey: "learning.navigation.assignments", items: [{ to: "/teacher/assignments/new", labelKey: "learning.navigation.createAssignment", icon: PlusCircle }] },
];

function TeacherNavigation({ classes }: { classes: Array<{ classGroup: { id: string; name: string } }> }) {
  const { t } = useTranslation();
  const primaryClassId = classes[0]?.classGroup.id;
  const classLinks = primaryClassId ? [
    { to: `/teacher/classes/${primaryClassId}`, labelKey: "learning.navigation.classOverview" },
    { to: `/teacher/classes/${primaryClassId}/assignments/history`, labelKey: "learning.navigation.assignmentHistory" },
    { to: `/teacher/classes/${primaryClassId}/parents`, labelKey: "learning.navigation.parents" },
    { to: `/teacher/classes/${primaryClassId}/gradebook`, labelKey: "learning.navigation.gradebook" },
    { to: `/teacher/classes/${primaryClassId}/gradebook/reports`, labelKey: "learning.navigation.gradebookReports" },
    { to: `/teacher/classes/${primaryClassId}/gradebook/settings`, labelKey: "learning.navigation.gradebookSettings" },
    { to: `/teacher/classes/${primaryClassId}/gamification`, labelKey: "learning.navigation.classGamification" },
  ] : [];
  const linkClass = (active: boolean) => [
    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
    active ? "bg-slate-900 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950",
  ].join(" ");

  return (
    <nav className="space-y-5" aria-label={t("learningShell.teacherNavigation")}>
      {navigationGroups.map((group) => (
        <div key={group.labelKey ?? "dashboard"}>
          {group.labelKey && <p className="px-3 text-xs font-semibold uppercase tracking-wide text-slate-400">{t(group.labelKey)}</p>}
          <div className={group.labelKey ? "mt-2 space-y-1" : "space-y-1"}>
            {group.items.map(({ to, labelKey, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className={({ isActive }) => linkClass(isActive)}>
                <Icon size={18} />{t(labelKey)}
              </NavLink>
            ))}
          </div>
        </div>
      ))}
      {classLinks.length > 0 && (
        <div className="border-t border-slate-200 pt-4">
          <p className="px-3 text-xs font-semibold uppercase tracking-wide text-slate-400">{t("learning.navigation.academic")}</p>
          <div className="mt-2 space-y-1">
            {classLinks.map((item) => <NavLink key={item.to} to={item.to} className={({ isActive }) => linkClass(isActive)}>{t(item.labelKey)}</NavLink>)}
          </div>
        </div>
      )}
      {classes.length > 0 && (
        <div className="border-t border-slate-200 pt-4">
          <p className="px-3 text-xs font-semibold uppercase tracking-wide text-slate-400">{t("learning.navigation.myClasses")}</p>
          <div className="mt-2 space-y-1">
            {classes.slice(0, 8).map((item) => (
              <NavLink key={item.classGroup.id} to={`/teacher/classes/${item.classGroup.id}`} className={({ isActive }) => linkClass(isActive)}>
                {item.classGroup.name}
              </NavLink>
            ))}
          </div>
        </div>
      )}
    </nav>
  );
}

export default function TeacherLayout() {
  const { user, loading } = useAuth();
  const teacherAccess = useQuery({
    queryKey: ["learning", "teacher-access", user?.id],
    queryFn: () => learningTeacherService.listTeacherClasses(user!.id),
    enabled: Boolean(user?.id) && !loading,
    staleTime: 60_000,
  });

  if (loading || teacherAccess.isPending) {
    return <div className="min-h-screen bg-slate-50 p-6"><div className="mx-auto h-24 max-w-7xl animate-pulse rounded-2xl bg-slate-200" /></div>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (teacherAccess.isError || !teacherAccess.data?.length) return <Navigate to="/login" replace />;

  return (
    <ProtectedRoute>
      <LearningWorkspaceShell role="teacher" navigation={<TeacherNavigation classes={teacherAccess.data} />}>
        <Outlet />
      </LearningWorkspaceShell>
    </ProtectedRoute>
  );
}
