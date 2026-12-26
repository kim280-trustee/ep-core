import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { useTranslation } from "@/core/i18n/useTranslation";
import { useAuthorization } from "@/features/auth/authorization/useAuthorization";
import { learningAcademicService } from "@/features/learning-academic";
import { learningSchoolAdminService } from "../services/learning-school-admin.service";
import { learningEnrollmentService } from "@/features/learning-enrollment";

const fieldClass = "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900";
const buttonClass = "inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50";


export default function SchoolStudentAdmissionsPage() {
  const { user, loading: authLoading } = useAuth();
  const { t } = useTranslation();
  const authorization = useAuthorization();
  const queryClient = useQueryClient();
  const canManage = authorization.hasPermission("learning.academic.manage");
  const [selectedOrganizationId, setSelectedOrganizationId] = useState("");
  const [classGroupId, setClassGroupId] = useState("");
  const [studentName, setStudentName] = useState("");
  const [studentEmail, setStudentEmail] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [pendingInvitationId, setPendingInvitationId] = useState("");

  const organizationsQuery = useQuery({
    queryKey: ["school-admin", "organizations", user?.id],
    queryFn: () => learningSchoolAdminService.listManageableOrganizations(user!.id),
    enabled: Boolean(user?.id) && !authLoading && !authorization.loading && canManage,
  });
  const organizations = organizationsQuery.data ?? [];
  const organizationId = selectedOrganizationId && organizations.some((item) => item.id === selectedOrganizationId)
    ? selectedOrganizationId : organizations[0]?.id || "";
  const classesQuery = useQuery({
    queryKey: ["school-admin", "admissions-classes", organizationId],
    queryFn: () => learningAcademicService.listClassGroups(organizationId),
    enabled: Boolean(organizationId && canManage),
  });
  const classes = (classesQuery.data ?? []).filter((item) => item.status === "active");
  const academicYearsQuery = useQuery({
    queryKey: ["school-admin", "admissions-academic-years", organizationId],
    queryFn: () => learningAcademicService.listAcademicYears(organizationId),
    enabled: Boolean(organizationId && canManage),
  });
  const gradeCurriculumIds = [...new Set(classes.map((item) => item.curriculumId))];
  const gradeLevelsQuery = useQuery({
    queryKey: ["school-admin", "admissions-grade-levels", organizationId, gradeCurriculumIds],
    queryFn: async () => {
      const groups = await Promise.all(gradeCurriculumIds.map((curriculumId) =>
        learningAcademicService.listGradeLevels(curriculumId),
      ));
      return groups.flat();
    },
    enabled: Boolean(organizationId && canManage && gradeCurriculumIds.length),
  });
  const academicYearById = new Map((academicYearsQuery.data ?? []).map((item) => [item.id, item] as const));
  const gradeLevelById = new Map((gradeLevelsQuery.data ?? []).map((item) => [item.id, item] as const));

  const pendingInvitationsQuery = useQuery({
    queryKey: ["school-admin", "pending-student-invitations", organizationId],
    queryFn: () => learningEnrollmentService.listPendingStudentInvitations(organizationId),
    enabled: Boolean(organizationId && canManage),
  });

  const retryInvitationMutation = useMutation({
    mutationFn: (invitationId: string) => learningEnrollmentService.retryStudentInvitation(invitationId),
    onSuccess: async () => {
      setErrorMessage("");
      setNotice(t("schoolAdmin.studentInvitationSent"));
      setPendingInvitationId("");
      await queryClient.invalidateQueries({ queryKey: ["school-admin", "pending-student-invitations", organizationId] });
    },
    onError: async (error) => {
      const invitationError = error as Error & { invitationId?: string };
      if (invitationError.invitationId) setPendingInvitationId(invitationError.invitationId);
      setNotice("");
      setErrorMessage(invitationError.message || t("admissionsUi.invitationFailed"));
      await queryClient.invalidateQueries({ queryKey: ["school-admin", "pending-student-invitations", organizationId] });
    },
  });

  const inviteMutation = useMutation({
    mutationFn: () => {
      if (!organizationId || !classes.some((item) => item.id === classGroupId) || !studentName.trim() || !studentEmail.trim()) {
        throw new Error(t("admissionsUi.completeRequiredFields"));
      }
      return learningEnrollmentService.inviteStudent({
        organizationId,
        classGroupId,
        studentName: studentName.trim(),
        studentEmail: studentEmail.trim().toLowerCase(),
        ...(pendingInvitationId ? { invitationId: pendingInvitationId } : {}),
      });
    },
    onSuccess: async (result) => {
      setErrorMessage("");
      setPendingInvitationId("");
      setNotice(result.sent
        ? t("schoolAdmin.studentInvitationSent")
        : t("schoolAdmin.studentInvitationUnconfirmed"));
      setStudentName("");
      setStudentEmail("");
      await queryClient.invalidateQueries({ queryKey: ["school-admin"] });
    },
    onError: (error) => {
      setNotice("");
      const invitationError = error as Error & { invitationId?: string };
      if (invitationError.invitationId) setPendingInvitationId(invitationError.invitationId);
      setErrorMessage(invitationError.message || t("admissionsUi.invitationFailed"));
      void queryClient.invalidateQueries({ queryKey: ["school-admin", "pending-student-invitations", organizationId] });
    },
  });

  if (authLoading || authorization.loading) {
    return <main className="mx-auto max-w-4xl p-8"><div className="h-28 animate-pulse rounded-2xl bg-slate-200" /></main>;
  }
  if (!user) return <main className="mx-auto max-w-4xl p-8">{t("schoolAdmin.signInAdmissions")}</main>;
  if (!canManage) return <main className="mx-auto max-w-4xl rounded-2xl border border-amber-200 bg-amber-50 p-8 text-amber-950"><h1 className="text-xl font-semibold">{t("schoolAdmin.accessRequired")}</h1><p className="mt-2 text-sm">{t("schoolAdmin.attendancePermission")}</p><Link className="mt-4 inline-block underline" to="/school-admin">{t("schoolAdmin.return")}</Link></main>;

  return (
    <main className="mx-auto max-w-5xl space-y-6">
      <header className="rounded-2xl bg-slate-900 p-6 text-white sm:p-8">
        <p className="text-sm text-slate-300">E&P Learning · {t("schoolAdmin.setup")}</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{t("schoolAdmin.newAdmissions")}</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-300">{t("schoolAdmin.admissionsDescription")}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/school-admin" className="rounded-xl border border-white/30 px-4 py-2.5 text-sm font-semibold hover:bg-white/10">{t("schoolAdmin.setup")}</Link>
          <Link to="/school-admin/parents" className="rounded-xl border border-white/30 px-4 py-2.5 text-sm font-semibold hover:bg-white/10">{t("schoolAdmin.parentLinks")}</Link>
        </div>
      </header>

      {errorMessage && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{errorMessage}</div>}
      {pendingInvitationId && <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">{t("schoolAdmin.studentInvitationRetryDescription")}</div>}
      {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">{notice}</div>}
      {organizationsQuery.isError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{t("schoolAdmin.schoolListError")} {t("schoolAdmin.refreshAndRetry")}</div>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-slate-950">{t("schoolAdmin.inviteStudent")}</h2>
        <p className="mt-1 text-sm text-slate-500">{t("schoolAdmin.invitationExpiry")}</p>
        <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); setErrorMessage(""); setNotice(""); void inviteMutation.mutateAsync().catch(() => undefined); }}>
          <label className="text-sm font-medium text-slate-700">{t("schoolAdmin.schoolOrganization")}
            <select className={fieldClass} value={organizationId} disabled={Boolean(pendingInvitationId)} onChange={(event) => { setSelectedOrganizationId(event.target.value); setClassGroupId(""); setErrorMessage(""); setNotice(""); }} required>
              <option value="">{t("schoolAdmin.selectSchool")}</option>
              {organizations.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700">{t("schoolAdmin.class")}
            <select className={fieldClass} value={classGroupId} disabled={Boolean(pendingInvitationId)} onChange={(event) => setClassGroupId(event.target.value)} required>
              <option value="">{t("schoolAdmin.selectActiveClass")}</option>
              {classes.map((item) => {
                const academicYear = academicYearById.get(item.academicYearId);
                const gradeLevel = gradeLevelById.get(item.gradeLevelId);
                const academicContext = [academicYear?.name, gradeLevel?.name].filter(Boolean).join(" · ");
                return <option key={item.id} value={item.id}>{academicContext ? `${academicContext} · ` : ""}{item.name} ({item.code})</option>;
              })}
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700">{t("schoolAdmin.studentFullName")}
            <input className={fieldClass} value={studentName} readOnly={Boolean(pendingInvitationId)} onChange={(event) => setStudentName(event.target.value)} maxLength={120} autoComplete="name" required />
          </label>
          <label className="text-sm font-medium text-slate-700">{t("schoolAdmin.studentEmail")}
            <input className={fieldClass} type="email" value={studentEmail} readOnly={Boolean(pendingInvitationId)} onChange={(event) => setStudentEmail(event.target.value)} maxLength={254} autoComplete="email" required />
          </label>
          <div className="sm:col-span-2">
            {classesQuery.isPending && <p className="mb-3 text-sm text-slate-500">{t("schoolAdmin.loadingClasses")}</p>}
            {classesQuery.isError && <p role="alert" className="mb-3 text-sm text-red-700">{t("schoolAdmin.classesLoadError")}</p>}
            {!classesQuery.isPending && !classesQuery.isError && classes.length === 0 && <p className="mb-3 text-sm text-amber-800">{t("schoolAdmin.createClassFirst")}</p>}
            <div className="flex flex-wrap gap-2">
              <button className={buttonClass} type="submit" disabled={inviteMutation.isPending || classesQuery.isPending || !classes.length || !organizationId || !classes.some((item) => item.id === classGroupId)}>
                {inviteMutation.isPending ? t("schoolAdmin.sendingInvitation") : pendingInvitationId ? t("schoolAdmin.retryStudentInvitation") : t("schoolAdmin.sendInvitation")}
              </button>
              {pendingInvitationId && (
                <button
                  className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700"
                  type="button"
                  onClick={() => {
                    setPendingInvitationId("");
                    setStudentName("");
                    setStudentEmail("");
                    setErrorMessage("");
                    setNotice("");
                  }}
                >
                  {t("schoolAdmin.inviteStudent")}
                </button>
              )}
            </div>
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-slate-950">{t("schoolAdmin.pendingStudentInvitations")}</h2>
        <p className="mt-1 text-sm text-slate-500">{t("schoolAdmin.pendingStudentInvitationsDescription")}</p>
        {pendingInvitationsQuery.isPending ? (
          <p className="mt-4 text-sm text-slate-500">{t("common.loading")}</p>
        ) : pendingInvitationsQuery.isError ? (
          <p role="alert" className="mt-4 text-sm text-red-700">{t("schoolAdmin.pendingStudentInvitationsLoadError")}</p>
        ) : (pendingInvitationsQuery.data ?? []).length ? (
          <div className="mt-4 space-y-3">
            {(pendingInvitationsQuery.data ?? []).map((invitation) => (
              <div key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{invitation.student_name}</p>
                  <p className="break-all text-sm text-slate-600">{invitation.student_email}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {(classes.find((item) => item.id === invitation.class_group_id)?.name ?? t("schoolAdmin.class"))}
                    {" · "}{t("schoolAdmin.invitationExpires")} {new Date(invitation.expires_at).toLocaleDateString()}
                  </p>
                </div>
                {new Date(invitation.expires_at).getTime() <= Date.now() ? (
                  <span className="rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">
                    {t("schoolAdmin.studentInvitationExpired")}
                  </span>
                ) : invitation.email_sent_at ? (
                  <span className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">
                    {t("schoolAdmin.studentInvitationEmailSent")}
                  </span>
                ) : (
                  <button
                    type="button"
                    className={buttonClass}
                    disabled={retryInvitationMutation.isPending}
                    onClick={() => retryInvitationMutation.mutate(invitation.id)}
                  >
                    {retryInvitationMutation.isPending ? t("schoolAdmin.sendingInvitation") : t("schoolAdmin.retryStudentInvitation")}
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-4 text-sm text-slate-500">{t("schoolAdmin.noPendingStudentInvitations")}</p>
        )}
      </section>
    </main>
  );
}
