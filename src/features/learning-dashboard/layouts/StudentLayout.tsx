import { Award, BookOpen, CalendarDays, Compass, Languages, LayoutDashboard, TrendingUp, Sparkles, Bell, Gamepad2 } from "lucide-react";
import { Outlet } from "react-router-dom";
import { useTranslation } from "@/core/i18n/useTranslation";
import { LearningLanguageSelector } from "@/features/learning-shared/components/LearningLanguageSelector";
import { LearningPortalShell, type LearningPortalNavigationGroup } from "@/features/learning-shared/components/LearningPortalShell";

export default function StudentLayout() {
  const { t } = useTranslation();
  const navigationGroups: LearningPortalNavigationGroup[] = [
    {
      items: [
        { to: "/learning", label: t("learning.dashboard"), icon: LayoutDashboard, end: true },
        { to: "/learning/today", label: "Daily Hub", icon: CalendarDays },
        { to: "/learning/live-games", label: t("liveGames.navigation"), icon: Gamepad2 },
        { to: "/learning/coach", label: "AI Coach", icon: Sparkles },
        { to: "/learning/assignments", label: t("learning.assignments"), icon: BookOpen },
        { to: "/learning/progress", label: t("learning.progress"), icon: TrendingUp },
        { to: "/learning/recommendations", label: t("learning.recommendations"), icon: Compass },
        { to: "/learning/rewards", label: t("learning.rewards"), icon: Award },
        { to: "/learning/vocabulary", label: t("learning.vocabulary"), icon: Languages },
        { to: "/calendar", label: t("learning.schoolCalendar"), icon: CalendarDays },
        { to: "/notifications", label: t("learning.notifications"), icon: Bell },
        { to: "/marketplace", label: t("learning.extraClasses"), icon: Compass },
      ],
    },
  ];

  return (
    <LearningPortalShell
      portalTitle={t("learning.studentWorkspace")}
      navigationLabel="Student portal navigation"
      navigationGroups={navigationGroups}
      headerExtras={<LearningLanguageSelector compact />}
    >
      <Outlet />
    </LearningPortalShell>
  );
}
