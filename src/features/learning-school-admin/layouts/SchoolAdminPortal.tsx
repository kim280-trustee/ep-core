import type { ReactNode } from "react";
import { BookOpen, CalendarDays, GraduationCap, School, Users, ClipboardCheck, Megaphone } from "lucide-react";
import { useTranslation } from "@/core/i18n/useTranslation";
import { LearningLanguageSelector } from "@/features/learning-shared/components/LearningLanguageSelector";
import { LearningPortalShell, type LearningPortalNavigationGroup } from "@/features/learning-shared/components/LearningPortalShell";

interface Props {
  children: ReactNode;
}

export function SchoolAdminPortal({ children }: Props) {
  const { t } = useTranslation();
  const navigationGroups: LearningPortalNavigationGroup[] = [
    {
      items: [
        { to: "/school-admin", label: "School overview", icon: School, end: true },
        { to: "/school-admin/analytics", label: "School analytics", icon: ClipboardCheck },
        { to: "/school-admin/admissions", label: "Student admissions", icon: GraduationCap },
        { to: "/student/invite", label: "Invite students", icon: Users },
        { to: "/school-admin/parents", label: "Parent links", icon: Users },
        { to: "/school-admin/staff", label: "Staff administration", icon: Users },
        { to: "/school-admin/timetable", label: "School timetable", icon: CalendarDays },
        { to: "/school-admin/attendance-report", label: "Attendance reports", icon: ClipboardCheck },
        { to: "/school-admin/teacher-leave", label: "Teacher leave", icon: CalendarDays },
        { to: "/school-admin/announcements", label: "Announcements", icon: Megaphone },
      ],
    },
  ];

  return (
    <LearningPortalShell
      portalTitle={t("learning.schoolAdminWorkspace")}
      navigationLabel="School administration navigation"
      navigationGroups={navigationGroups}
      headerExtras={<LearningLanguageSelector compact />}
    >
      {children}
    </LearningPortalShell>
  );
}
