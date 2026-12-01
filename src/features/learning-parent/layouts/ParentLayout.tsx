import { Home, UserPlus, Search, Bell, Megaphone, CalendarDays } from "lucide-react";
import { Outlet } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { learningSchoolAnnouncementsService } from "@/features/learning-school-announcements";
import { useAuth } from "@/core/auth";
import { useTranslation } from "@/core/i18n/useTranslation";
import { LearningLanguageSelector } from "@/features/learning-shared/components/LearningLanguageSelector";
import { LearningPortalShell, type LearningPortalNavigationGroup } from "@/features/learning-shared/components/LearningPortalShell";

export default function ParentLayout() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const announcementsQuery = useQuery({
    queryKey: ["learning", "parent", "school-announcements", user?.id],
    queryFn: () => learningSchoolAnnouncementsService.listForParent(50),
    enabled: Boolean(user?.id),
    staleTime: 30_000,
  });
  const unreadAnnouncementCount = (announcementsQuery.data ?? []).filter((item) => !item.read_at).length;
  const navigationGroups: LearningPortalNavigationGroup[] = [
    {
      items: [
        { to: "/parent", label: t("learning.dashboard"), icon: Home, end: true },
        { to: "/parent/invite", label: t("learning.invitation"), icon: UserPlus },
        { to: "/parent/announcements", label: t("learning.announcements"), icon: Megaphone, badge: unreadAnnouncementCount > 99 ? "99+" : unreadAnnouncementCount > 0 ? String(unreadAnnouncementCount) : undefined },
        { to: "/calendar", label: t("learning.schoolCalendar"), icon: CalendarDays },
        { to: "/notifications", label: t("learning.notifications"), icon: Bell },
        { to: "/marketplace", label: t("learning.extraClasses"), icon: Search },
      ],
    },
  ];

  return (
    <LearningPortalShell
      portalTitle={t("learning.parentPortal")}
      navigationLabel="Parent portal navigation"
      navigationGroups={navigationGroups}
      headerExtras={<LearningLanguageSelector scope="parent" compact />}
    >
      <Outlet />
    </LearningPortalShell>
  );
}
