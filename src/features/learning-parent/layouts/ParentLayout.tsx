import { Home, UserPlus, Search, Bell, Megaphone, CalendarDays } from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { learningSchoolAnnouncementsService } from "@/features/learning-school-announcements";
import { useAuth } from "@/core/auth";
import { useTranslation } from "@/core/i18n/useTranslation";
import { LearningWorkspaceShell } from "@/features/learning-shared/components/LearningWorkspaceShell";

const items = [
  { to: "/parent", labelKey: "learning.navigation.dashboard", icon: Home, end: true },
  { to: "/parent/invite", labelKey: "learning.navigation.invitation", icon: UserPlus },
  { to: "/parent/announcements", labelKey: "learning.navigation.announcements", icon: Megaphone },
  { to: "/calendar", labelKey: "learning.navigation.schoolCalendar", icon: CalendarDays },
  { to: "/notifications", labelKey: "learning.navigation.notifications", icon: Bell },
  { to: "/marketplace", labelKey: "learning.navigation.extraClasses", icon: Search },
];

function ParentNavigation({ unreadAnnouncementCount }: { unreadAnnouncementCount: number }) {
  const { t } = useTranslation();
  return (
    <nav className="space-y-1" aria-label={t("learningShell.parentNavigation")}>
      {items.map(({ to, labelKey, icon: Icon, end }) => (
        <NavLink key={to} to={to} end={end} className={({ isActive }) => [
          "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
          isActive ? "bg-slate-900 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950",
        ].join(" ")}>
          <Icon size={18} />
          <span className="flex-1">{t(labelKey)}</span>
          {labelKey === "learning.navigation.announcements" && unreadAnnouncementCount > 0 && (
            <span aria-label={`${unreadAnnouncementCount} unread announcements`} className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-bold text-indigo-800">
              {unreadAnnouncementCount > 99 ? "99+" : unreadAnnouncementCount}
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

export default function ParentLayout() {
  const { user } = useAuth();
  const announcementsQuery = useQuery({
    queryKey: ["learning", "parent", "school-announcements", user?.id],
    queryFn: () => learningSchoolAnnouncementsService.listForParent(50),
    enabled: Boolean(user?.id),
    staleTime: 30_000,
  });
  const unreadAnnouncementCount = (announcementsQuery.data ?? []).filter((item) => !item.read_at).length;

  return (
    <LearningWorkspaceShell role="parent" navigation={<ParentNavigation unreadAnnouncementCount={unreadAnnouncementCount} />}>
      <Outlet />
    </LearningWorkspaceShell>
  );
}
