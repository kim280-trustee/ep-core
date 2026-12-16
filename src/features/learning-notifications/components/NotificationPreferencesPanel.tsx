import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, LoaderCircle } from "lucide-react";
import { useAuth } from "@/core/auth";
import { useTranslation } from "@/core/i18n/useTranslation";
import { learningNotificationsService } from "../services/learning-notifications.service";
import type { LearningNotificationPreferenceType } from "../types/learning-notification.types";

const preferences: { type: LearningNotificationPreferenceType; labelKey: string; descriptionKey: string }[] = [
  { type: "marketplace.booking_requested", labelKey: "notificationPreferences.bookingRequested", descriptionKey: "notificationPreferences.bookingRequestedHelp" },
  { type: "marketplace.booking_confirmed", labelKey: "notificationPreferences.bookingConfirmed", descriptionKey: "notificationPreferences.bookingConfirmedHelp" },
  { type: "marketplace.booking_declined", labelKey: "notificationPreferences.bookingDeclined", descriptionKey: "notificationPreferences.bookingDeclinedHelp" },
  { type: "marketplace.booking_cancelled", labelKey: "notificationPreferences.bookingCancelled", descriptionKey: "notificationPreferences.bookingCancelledHelp" },
  { type: "learning.assignment_published", labelKey: "notificationPreferences.assignmentPublished", descriptionKey: "notificationPreferences.assignmentPublishedHelp" },
  { type: "learning.assessment_result_available", labelKey: "notificationPreferences.assessmentResult", descriptionKey: "notificationPreferences.assessmentResultHelp" },
  { type: "learning.parent_assignment_published", labelKey: "notificationPreferences.childAssignment", descriptionKey: "notificationPreferences.childAssignmentHelp" },
  { type: "learning.parent_assessment_result_available", labelKey: "notificationPreferences.childAssessment", descriptionKey: "notificationPreferences.childAssessmentHelp" },
  { type: "school.parent_attendance_recorded", labelKey: "notificationPreferences.childAttendance", descriptionKey: "notificationPreferences.childAttendanceHelp" },
  { type: "school.student_invitation_accepted", labelKey: "notificationPreferences.studentInvitation", descriptionKey: "notificationPreferences.studentInvitationHelp" },
  { type: "school.announcement_published", labelKey: "notificationPreferences.schoolAnnouncement", descriptionKey: "notificationPreferences.schoolAnnouncementHelp" },
];

export default function NotificationPreferencesPanel() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const queryKey = ["learning-notifications", "preferences", user?.id];
  const query = useQuery({
    queryKey,
    queryFn: () => learningNotificationsService.getPreferences(),
    enabled: Boolean(user?.id),
  });
  const save = useMutation({
    mutationFn: (input: { notificationType: LearningNotificationPreferenceType; enabled: boolean }) =>
      learningNotificationsService.setPreference(input.notificationType, input.enabled),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey });
    },
  });

  if (!user) return null;

  const saved = new Map((query.data ?? []).map((item) => [item.notification_type, item.in_app_enabled]));

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="notification-preferences-title">
      <div className="flex items-start gap-3">
        <span className="rounded-xl bg-indigo-50 p-3 text-indigo-700"><BellRing size={21} /></span>
        <div>
          <h2 id="notification-preferences-title" className="text-lg font-bold text-slate-950">{t("notificationPreferences.title")}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">{t("notificationPreferences.intro")}</p>
        </div>
      </div>

      {query.isPending ? (
        <div className="flex items-center gap-2 py-3 text-sm text-slate-500"><LoaderCircle className="animate-spin" size={16} /> {t("notificationPreferences.loading")}</div>
      ) : query.isError ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {t("notificationPreferences.loadError")}
          <button type="button" className="ml-2 font-semibold underline" onClick={() => void query.refetch()}>{t("notificationPreferences.retry")}</button>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {preferences.map((item) => {
            const enabled = saved.get(item.type) ?? true;
            const pending = save.isPending && save.variables?.notificationType === item.type;
            return (
              <label key={item.type} className="flex cursor-pointer items-start justify-between gap-4 py-3.5">
                <span>
                  <span className="block text-sm font-semibold text-slate-900">{t(item.labelKey)}</span>
                  <span className="mt-1 block text-sm leading-5 text-slate-500">{t(item.descriptionKey)}</span>
                </span>
                <input
                  type="checkbox"
                  className="mt-1 size-5 shrink-0 accent-indigo-600"
                  checked={enabled}
                  disabled={save.isPending}
                  aria-label={t(item.labelKey)}
                  onChange={(event) => save.mutate({ notificationType: item.type, enabled: event.currentTarget.checked })}
                />
                {pending && <span className="sr-only">{t("notificationPreferences.saving")}</span>}
              </label>
            );
          })}
        </div>
      )}

      {save.isError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{t("notificationPreferences.saveError")}</p>}
      {save.isSuccess && <p role="status" className="text-sm font-medium text-emerald-700">{t("notificationPreferences.saved")}</p>}
      <p className="text-xs leading-5 text-slate-500">{t("notificationPreferences.note")}</p>
    </section>
  );
}
