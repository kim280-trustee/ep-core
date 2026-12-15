import { Award, BookOpen, CalendarDays, Compass, Languages, LayoutDashboard, TrendingUp, GraduationCap, Sparkles, Bell } from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";
import { useTranslation } from "@/core/i18n/useTranslation";
import { LearningWorkspaceShell } from "@/features/learning-shared/components/LearningWorkspaceShell";

const items = [
  { to: "/learning", labelKey: "learning.navigation.dashboard", icon: LayoutDashboard, end: true },
  { to: "/learning/today", labelKey: "learning.navigation.dailyHub", icon: CalendarDays },
  { to: "/learning/coach", labelKey: "learning.navigation.aiCoach", icon: Sparkles },
  { to: "/learning/assignments", labelKey: "learning.navigation.assignments", icon: BookOpen },
  { to: "/learning/progress", labelKey: "learning.navigation.progress", icon: TrendingUp },
  { to: "/learning/recommendations", labelKey: "learning.navigation.recommendations", icon: Compass },
  { to: "/learning/rewards", labelKey: "learning.navigation.rewards", icon: Award },
  { to: "/learning/vocabulary", labelKey: "learning.navigation.vocabulary", icon: Languages },
  { to: "/calendar", labelKey: "learning.navigation.schoolCalendar", icon: CalendarDays },
  { to: "/notifications", labelKey: "learning.navigation.notifications", icon: Bell },
  { to: "/marketplace", labelKey: "learning.navigation.extraClasses", icon: GraduationCap },
];

function StudentNavigation() {
  const { t } = useTranslation();
  return (
    <nav className="space-y-1" aria-label={t("learningShell.studentNavigation")}>
      {items.map(({ to, labelKey, icon: Icon, end }) => (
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

export default function StudentLayout() {
  return (
    <LearningWorkspaceShell role="student" navigation={<StudentNavigation />}>
      <Outlet />
    </LearningWorkspaceShell>
  );
}
