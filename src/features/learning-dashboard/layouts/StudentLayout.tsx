import { Award, BookOpen, CalendarDays, Compass, Languages, LayoutDashboard, TrendingUp, Sparkles, Bell, Gamepad2, GraduationCap } from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";
import { useTranslation } from "@/core/i18n/useTranslation";
import { LearningWorkspaceShell } from "@/features/learning-shared/components/LearningWorkspaceShell";

type StudentNavigationItem = { to: string; label: string; icon: typeof LayoutDashboard; end?: boolean };

const items: StudentNavigationItem[] = [
  { to: "/learning", label: "learning.studentNav.dashboard", icon: LayoutDashboard, end: true },
  { to: "/learning/today", label: "learning.studentNav.dailyHub", icon: CalendarDays },
  { to: "/learning/live-games", label: "learning.studentNav.liveGames", icon: Gamepad2 },
  { to: "/learning/coach", label: "learning.studentNav.aiCoach", icon: Sparkles },
  { to: "/learning/assignments", label: "learning.studentNav.assignments", icon: BookOpen },
  { to: "/learning/progress", label: "learning.studentNav.progress", icon: TrendingUp },
  { to: "/learning/recommendations", label: "learning.studentNav.recommendations", icon: Compass },
  { to: "/learning/rewards", label: "learning.studentNav.rewards", icon: Award },
  { to: "/learning/vocabulary", label: "learning.studentNav.vocabulary", icon: Languages },
  { to: "/calendar", label: "learning.studentNav.calendar", icon: CalendarDays },
  { to: "/notifications", label: "learning.studentNav.notifications", icon: Bell },
  { to: "/marketplace", label: "learning.studentNav.extraClasses", icon: GraduationCap },
];

export default function StudentLayout() {
  const { t } = useTranslation();
  return (
    <LearningWorkspaceShell
      role="student"
      navigation={
        <nav className="space-y-1" aria-label={t("learning.studentNav.aria")}>
          {items.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => [
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
                isActive ? "bg-slate-900 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950",
              ].join(" ")}
            >
              <Icon size={18} />
              {t(label)}
            </NavLink>
          ))}
        </nav>
      }
    >
      <Outlet />
    </LearningWorkspaceShell>
  );
}
