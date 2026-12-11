import { BookOpen, BookOpenCheck, FileQuestion, FileText, Languages, LayoutDashboard, LogOut, PlusCircle, GraduationCap, Sparkles, Bell, Target, CalendarDays } from "lucide-react";
import { Navigate, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ProtectedRoute, useAuth } from "@/core/auth";
import { learningTeacherService } from "../services/learning-teacher.service";
import { useTranslation } from "@/core/i18n/useTranslation";

const navigationGroups: Array<{ labelKey: string | null; items: Array<{ to: string; labelKey: string; icon: typeof LayoutDashboard; end?: boolean }> }> = [
  {
    labelKey: null,
    items: [
      { to: "/teacher", labelKey: "learning.navigation.dashboard", icon: LayoutDashboard, end: true },
    ],
  },
  {
    labelKey: "learning.navigation.teaching",
    items: [
      { to: "/teacher/content", labelKey: "learning.navigation.contentLibrary", icon: FileText, end: false },
      { to: "/teacher/lesson-plans", labelKey: "learning.navigation.lessonPlanning", icon: BookOpenCheck, end: false },
      { to: "/teacher/vocabulary", labelKey: "learning.navigation.vocabulary", icon: Languages, end: false },
      { to: "/calendar", labelKey: "learning.navigation.schoolCalendar", icon: CalendarDays, end: false },
      { to: "/teacher/vocabulary/assignments/new", labelKey: "learning.navigation.vocabularyAssignment", icon: BookOpenCheck, end: false },
      { to: "/notifications", labelKey: "learning.navigation.notifications", icon: Bell, end: false },
      { to: "/marketplace", labelKey: "learning.navigation.extraClasses", icon: GraduationCap, end: false },
      { to: "/teacher/authoring", labelKey: "learning.navigation.authoring", icon: BookOpen, end: false },
      { to: "/teacher/ai-assistant", labelKey: "learning.navigation.aiAssistant", icon: Sparkles, end: false },
      { to: "/teacher/interventions", labelKey: "learning.navigation.studentSupport", icon: Target, end: false },
      { to: "/teacher/question-bank", labelKey: "learning.navigation.questionBank", icon: FileQuestion, end: false },
    ],
  },
  {
    labelKey: "learning.navigation.assignments",
    items: [
      { to: "/teacher/assignments/new", labelKey: "learning.navigation.createAssignment", icon: PlusCircle, end: false },
    ],
  },
];

export default function TeacherLayout() {
  const { user, loading, logout } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);
  const teacherAccess = useQuery({
    queryKey: ["learning", "teacher-access", user?.id],
    queryFn: () => learningTeacherService.listTeacherClasses(user!.id),
    enabled: Boolean(user?.id) && !loading,
    staleTime: 60_000,
  });

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 p-6">
        <div className="mx-auto h-24 max-w-7xl animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (teacherAccess.isPending) {
    return (
      <div className="min-h-screen bg-slate-50 p-6">
        <div className="mx-auto h-24 max-w-7xl animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  if (teacherAccess.isError || !teacherAccess.data?.length) {
    return <Navigate to="/login" replace />;
  }

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try { await logout(); navigate("/login", { replace: true }); }
    finally { setLoggingOut(false); }
  };

  const primaryClassId = teacherAccess.data?.[0]?.classGroup.id;
  const classLinks = primaryClassId ? [
    { to: "/teacher/classes/"+primaryClassId, labelKey: "learning.navigation.classOverview" },
    { to: "/teacher/classes/"+primaryClassId+"/assignments/history", labelKey: "learning.navigation.assignmentHistory" },
    { to: "/teacher/classes/"+primaryClassId+"/parents", labelKey: "learning.navigation.parents" },
    { to: "/teacher/classes/"+primaryClassId+"/gradebook", labelKey: "learning.navigation.gradebook" },
    { to: "/teacher/classes/"+primaryClassId+"/gradebook/reports", labelKey: "learning.navigation.gradebookReports" },
    { to: "/teacher/classes/"+primaryClassId+"/gradebook/settings", labelKey: "learning.navigation.gradebookSettings" },
    { to: "/teacher/classes/"+primaryClassId+"/gamification", labelKey: "learning.navigation.classGamification" },
  ] : [];

  const linkClass = (active: boolean) => [
    "inline-flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
    active ? "bg-slate-900 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
  ].join(" ");

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-slate-50">
        <div className="mx-auto flex min-h-screen max-w-[1600px]">
          <aside className="hidden w-72 shrink-0 border-r border-slate-200 bg-white p-4 lg:flex lg:flex-col">
            <div className="px-3 py-3">
              <p className="text-lg font-bold text-slate-950">E&P Learning</p>
              <p className="mt-1 text-xs text-slate-500">Teacher Workspace</p>
            </div>

            <nav className="mt-6 space-y-5" aria-label="Teacher portal navigation">
              {navigationGroups.map((group) => (
                <div key={group.labelKey ?? "dashboard"}>
                  {group.labelKey && <p className="px-3 text-xs font-semibold uppercase tracking-wide text-slate-400">{t(group.labelKey)}</p>}
                  <div className={group.labelKey ? "mt-2 space-y-1" : "space-y-1"}>
                    {group.items.map(({ to, labelKey, icon: Icon, end }) => (
                      <NavLink key={to} to={to} end={end} className={({ isActive }) => linkClass(isActive)}>
                        <Icon size={18} />
                        {t(labelKey)}
                      </NavLink>
                    ))}
                  </div>
                </div>
              ))}
            </nav>

            <div className="mt-6 border-t border-slate-200 pt-4">
              <p className="px-3 text-xs font-semibold uppercase tracking-wide text-slate-400">{t("learning.navigation.academic")}</p>
              <div className="mt-2 space-y-1">
                {classLinks.map(item => (
                  <NavLink key={item.to} to={item.to} className={({ isActive }) => linkClass(isActive)}>
                    {t(item.labelKey)}
                  </NavLink>
                ))}
              </div>
            </div>

            <div className="mt-6 border-t border-slate-200 pt-4">
              <p className="px-3 text-xs font-semibold uppercase tracking-wide text-slate-400">{t("learning.navigation.myClasses")}</p>
              <div className="mt-2 space-y-1">
                {teacherAccess.data.slice(0, 8).map(cls => (
                  <NavLink key={cls.classGroup.id} to={"/teacher/classes/"+cls.classGroup.id} className={({ isActive }) => linkClass(isActive)}>
                    {cls.classGroup.name}
                  </NavLink>
                ))}
              </div>
            </div>

            <div className="mt-auto border-t border-slate-200 pt-4">
              <p className="truncate px-3 text-xs text-slate-500">{user.email || ""}</p>
              <button type="button" onClick={() => void handleLogout()} disabled={loggingOut} className="mt-3 inline-flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50">
                <LogOut size={18}/>
                {loggingOut ? t("learning.navigation.signingOut") : t("learning.navigation.logout")}
              </button>
            </div>
          </aside>

          <main className="min-w-0 flex-1">
            <div className="border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-slate-950">E&P Learning</p>
                  <p className="text-xs text-slate-500">Teacher Workspace</p>
                </div>
                <button type="button" onClick={() => void handleLogout()} disabled={loggingOut} className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 disabled:opacity-50">
                  {loggingOut ? t("learning.navigation.signingOut") : t("learning.navigation.logout")}
                </button>
              </div>
              <nav className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label="Teacher mobile navigation">
                {navigationGroups.flatMap(group => group.items).map(({ to, labelKey, icon: Icon, end }) => (
                  <NavLink key={to} to={to} end={end} className={({ isActive }) => "inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold "+(isActive ? "bg-slate-900 text-white" : "text-slate-600 ring-1 ring-inset ring-slate-200")}>
                    <Icon size={16}/>
                    {t(labelKey)}
                  </NavLink>
                ))}
              </nav>
            </div>
            <div className="p-4 sm:p-6 lg:p-8"><Outlet /></div>
          </main>
        </div>
      </div>
    </ProtectedRoute>
  );
}
