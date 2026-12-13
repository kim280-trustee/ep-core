import { useEffect, useState } from "react";
import { BookOpen, CalendarDays, GraduationCap, School, Users } from "lucide-react";
import type { FormEvent, ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { useTranslation } from "@/core/i18n/useTranslation";
import { LearningLanguageSelector } from "@/features/learning-shared/components/LearningLanguageSelector";
import { useAuthorization } from "@/features/auth/authorization/useAuthorization";
import { learningAcademicService } from "@/features/learning-academic";
import { learningContentService } from "@/features/learning-content";
import type {
  AcademicPeriodStatus,
  ClassGroupStatus,
  LearningAcademicYear,
  LearningClassGroup,
  LearningTerm,
} from "@/features/learning-academic";
import { learningEnrollmentService } from "@/features/learning-enrollment";
import { learningSchoolAdminService } from "../services/learning-school-admin.service";
import { learningAttendanceService } from "../services/learning-attendance.service";
import type { LearningAttendanceHistoryRow, LearningAttendanceStatus, SchoolAttendanceReportRow } from "../types/learning-attendance.types";

const fieldClass = "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200";
const buttonClass = "inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButtonClass = "inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50";

type YearForm = { name: string; code: string; startsOn: string; endsOn: string; status: AcademicPeriodStatus };
type TermForm = { name: string; code: string; sequenceNo: string; startsOn: string; endsOn: string; status: AcademicPeriodStatus };
type ClassForm = { curriculumId: string; gradeLevelId: string; code: string; name: string; status: ClassGroupStatus };

const emptyYearForm: YearForm = { name: "", code: "", startsOn: "", endsOn: "", status: "planned" };
const emptyTermForm: TermForm = { name: "", code: "", sequenceNo: "1", startsOn: "", endsOn: "", status: "planned" };
const emptyClassForm: ClassForm = { curriculumId: "", gradeLevelId: "", code: "", name: "", status: "active" };

function localDateValue(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function errorText(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "The operation could not be completed. Check your access and the entered values, then try again.";
}

function attendanceCsvCell(value: string): string {
  const safeValue = /^[\t\n\r ]*[=+\-@]/.test(value) ? "'" + value : value;
  return /[",\r\n]/.test(safeValue) ? '"' + safeValue.replace(/"/g, '""') + '"' : safeValue;
}

function downloadAttendanceCsv(filename: string, rows: string[][]) {
  const csv = "\uFEFF" + rows.map((row) => row.map(attendanceCsvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_10px_32px_-22px_rgba(15,23,42,0.35)]">
      <div className="border-b border-slate-100 bg-gradient-to-r from-slate-50 via-white to-teal-50/40 px-5 py-4 sm:px-6">
        <h2 className="text-lg font-bold tracking-tight text-slate-900">{title}</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">{description}</p>
      </div>
      <div className="p-5 sm:p-6">{children}</div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block text-sm font-medium text-slate-700">{label}{children}</label>;
}

function SchoolDateInput({ value, onChange, language, className, required = false, min, max }: {
  value: string;
  onChange: (value: string) => void;
  language: string;
  className: string;
  required?: boolean;
  min?: string;
  max?: string;
}) {
  const toThaiDisplay = (iso: string) => {
    if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(iso)) return "";
    const [year, month, day] = iso.split("-").map(Number);
    return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${year + 543}`;
  };
  const [draft, setDraft] = useState(language === "th" ? toThaiDisplay(value) : value);
  useEffect(() => {
    setDraft(language === "th" ? toThaiDisplay(value) : value);
  }, [value, language]);
  if (language !== "th") {
    return <input className={className} type="date" required={required} value={value} min={min} max={max} onChange={(event) => onChange(event.target.value)} />;
  }
  const updateThaiDate = (next: string) => {
    setDraft(next);
    if (!next.trim()) { onChange(""); return; }
    const match = next.trim().match(/^(\\d{1,2})[/.\\-](\\d{1,2})[/.\\-](\\d{4})$/);
    if (!match) return;
    const day = Number(match[1]);
    const month = Number(match[2]);
    let year = Number(match[3]);
    if (year >= 2400) year -= 543;
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return;
    const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    if ((!min || iso >= min) && (!max || iso <= max)) onChange(iso);
  };
  return <input className={className} type="text" inputMode="numeric" autoComplete="off" placeholder="วว/ดด/ปปปป" aria-label="วันที่ รูปแบบ วัน/เดือน/ปี พ.ศ." required={required} value={draft} onChange={(event) => updateThaiDate(event.target.value)} onBlur={() => setDraft(toThaiDisplay(value))} />;
}

export default function SchoolAdministrationPage() {
  const { user, loading: authLoading } = useAuth();
  const { t, language } = useTranslation();
  const ui = (en: string, th: string) => language === "th" ? th : en;
  const translateAcademicStatus = (status: string) => status === "planned" ? t("schoolSetup.planned") : status === "active" ? t("schoolAdmin.active") : status === "inactive" ? t("schoolAdmin.inactive") : status === "closed" ? t("schoolSetup.closed") : status === "archived" ? t("schoolSetup.archived") : status;
  const academicDisplayName = (value: string) => language === "th" ? value.replace(/^Academic Year\s+(.+)$/i, "ปีการศึกษา $1").replace(/^Term\s+(\d+)$/i, "ภาคเรียนที่ $1") : value;
  const displaySchoolSubjectName = (value: string) => {
    if (language !== "th") return value;
    const standardNames: Record<string, string> = {
      English: "ภาษาอังกฤษ",
      Mathematics: "คณิตศาสตร์",
      Math: "คณิตศาสตร์",
      Science: "วิทยาศาสตร์",
      "Social Studies": "สังคมศึกษา",
      "Computer Studies": "วิชาคอมพิวเตอร์",
      "Thai Language": "ภาษาไทย",
      Art: "ศิลปะ",
      Music: "ดนตรี",
      "Physical Education": "สุขศึกษาและพลศึกษา",
    };
    return standardNames[value] ?? value;
  };
  const displaySchoolGradeName = (value: string) => language === "th" ? value.replace(/^Mathayom\s+(\d+)$/i, "มัธยมศึกษาปีที่ $1") : value;
  const formatSchoolDate = (value: string) => {
    if (language !== "th" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    const [year, month, day] = value.split("-").map(Number);
    return new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "numeric" }).format(new Date(year, month - 1, day));
  };
  const authorization = useAuthorization();
  const queryClient = useQueryClient();
  const canManage = authorization.hasPermission("learning.academic.manage");

  const [selectedOrganizationId, setSelectedOrganizationId] = useState("");
  const [selectedAcademicYearId, setSelectedAcademicYearId] = useState("");
  const [selectedClassGroupId, setSelectedClassGroupId] = useState("");
  const [yearForm, setYearForm] = useState<YearForm>(emptyYearForm);
  const [editingYearId, setEditingYearId] = useState("");
  const [termForm, setTermForm] = useState<TermForm>(emptyTermForm);
  const [editingTermId, setEditingTermId] = useState("");
  const [classForm, setClassForm] = useState<ClassForm>(emptyClassForm);
  const [editingClassId, setEditingClassId] = useState("");
  const [subjectToAdd, setSubjectToAdd] = useState("");
  const [catalogCurriculumId, setCatalogCurriculumId] = useState("");
  const [newSubjectForm, setNewSubjectForm] = useState({ code: "", name: "", description: "" });
  const [catalogSubjectId, setCatalogSubjectId] = useState("");
  const [newGradeForm, setNewGradeForm] = useState({ code: "", name: "", sequenceNo: "1", description: "" });
  const [alignmentSubjectId, setAlignmentSubjectId] = useState("");
  const [alignmentSkillId, setAlignmentSkillId] = useState("");
  const [alignmentTopicId, setAlignmentTopicId] = useState("");
  const [alignmentGradeLevelId, setAlignmentGradeLevelId] = useState("");
  const [alignmentForm, setAlignmentForm] = useState({ objectiveId: "", sequenceNo: "1", required: true, notes: "" });
  const [objectiveGraphObjectiveId, setObjectiveGraphObjectiveId] = useState("");
  const [objectiveGraphPrerequisiteId, setObjectiveGraphPrerequisiteId] = useState("");
  const [userToAdd, setUserToAdd] = useState("");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [membershipType, setMembershipType] = useState<"student" | "teacher">("student");
  const [attendanceDate, setAttendanceDate] = useState(localDateValue);
  const [historyEndDate, setHistoryEndDate] = useState(localDateValue);
  const [historyStartDate, setHistoryStartDate] = useState(() => { const date = new Date(); date.setDate(date.getDate() - 29); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; });
  const [attendanceDraft, setAttendanceDraft] = useState<{ contextKey: string; statuses: Record<string, LearningAttendanceStatus>; notes: Record<string, string> }>({ contextKey: "", statuses: {}, notes: {} });
  const [actionError, setActionError] = useState("");
  const [actionNotice, setActionNotice] = useState("");

  const organizationsQuery = useQuery({
    queryKey: ["school-admin", "organizations", user?.id],
    queryFn: () => learningSchoolAdminService.listManageableOrganizations(user!.id),
    enabled: Boolean(user?.id) && !authLoading && !authorization.loading && canManage,
  });
  const organizations = organizationsQuery.data ?? [];
  const organizationId = selectedOrganizationId || organizations[0]?.id || "";

  const workspaceQuery = useQuery({
    queryKey: ["school-admin", "workspace", organizationId],
    queryFn: async () => {
      const [academicYears, curricula, subjects, classGroups] = await Promise.all([
        learningAcademicService.listAcademicYears(organizationId),
        learningAcademicService.listCurricula(),
        learningAcademicService.listSubjects(),
        learningAcademicService.listClassGroups(organizationId),
      ]);
      return { academicYears, curricula, subjects, classGroups };
    },
    enabled: Boolean(organizationId) && canManage,
  });
  const workspace = workspaceQuery.data;
  const academicYears = workspace?.academicYears ?? [];
  const curricula = workspace?.curricula ?? [];
  const subjects = workspace?.subjects ?? [];
  const catalogCurriculumIdValue = catalogCurriculumId && curricula.some((item) => item.id === catalogCurriculumId)
    ? catalogCurriculumId
    : curricula[0]?.id ?? "";
  const catalogCurriculumSubjectsQuery = useQuery({
    queryKey: ["school-admin", "catalog-curriculum-subjects", catalogCurriculumIdValue],
    queryFn: () => learningAcademicService.listCurriculumSubjects(catalogCurriculumIdValue),
    enabled: Boolean(catalogCurriculumIdValue) && canManage,
  });
  const catalogCurriculumSubjects = catalogCurriculumSubjectsQuery.data ?? [];
  const catalogGradeLevelsQuery = useQuery({
    queryKey: ["school-admin", "catalog-grade-levels", catalogCurriculumIdValue],
    queryFn: () => learningAcademicService.listGradeLevels(catalogCurriculumIdValue),
    enabled: Boolean(catalogCurriculumIdValue) && canManage,
  });
  const catalogGradeLevels = catalogGradeLevelsQuery.data ?? [];
  const alignmentKnowledgeQuery = useQuery({
    queryKey: ["school-admin", "alignment-knowledge-catalog"],
    queryFn: async () => {
      const [skills, topics, objectives] = await Promise.all([
        learningContentService.listSkills(), learningContentService.listTopics(), learningContentService.listObjectives(),
      ]);
      return { skills, topics, objectives };
    },
    enabled: canManage,
  });
  const alignmentSkills = alignmentKnowledgeQuery.data?.skills ?? [];
  const alignmentTopics = alignmentKnowledgeQuery.data?.topics ?? [];
  const alignmentObjectives = alignmentKnowledgeQuery.data?.objectives ?? [];
  const alignmentSubjectIdValue = alignmentSubjectId && catalogCurriculumSubjects.some((item) => item.subjectId === alignmentSubjectId)
    ? alignmentSubjectId : catalogCurriculumSubjects[0]?.subjectId ?? "";
  const alignmentSubjectSkills = alignmentSkills.filter((item) => item.subjectId === alignmentSubjectIdValue);
  const alignmentSkillIdValue = alignmentSkillId && alignmentSubjectSkills.some((item) => item.id === alignmentSkillId)
    ? alignmentSkillId : alignmentSubjectSkills[0]?.id ?? "";
  const alignmentSkillTopics = alignmentTopics.filter((item) => item.skillId === alignmentSkillIdValue);
  const alignmentTopicIdValue = alignmentTopicId && alignmentSkillTopics.some((item) => item.id === alignmentTopicId)
    ? alignmentTopicId : alignmentSkillTopics[0]?.id ?? "";
  const alignmentTopicObjectives = alignmentObjectives.filter((item) => item.topicId === alignmentTopicIdValue);
  const alignmentGradeLevelIdValue = alignmentGradeLevelId && catalogGradeLevels.some((item) => item.id === alignmentGradeLevelId)
    ? alignmentGradeLevelId : catalogGradeLevels[0]?.id ?? "";
  const objectiveTopicById = new Map(alignmentTopics.map((item) => [item.id, item]));
  const skillById = new Map(alignmentSkills.map((item) => [item.id, item]));
  const alignmentSubjectObjectiveIds = new Set(alignmentObjectives.filter((item) => {
    const topic = objectiveTopicById.get(item.topicId);
    return topic ? skillById.get(topic.skillId)?.subjectId === alignmentSubjectIdValue : false;
  }).map((item) => item.id));
  const curriculumGradeAlignmentsQuery = useQuery({
    queryKey: ["school-admin", "curriculum-grade-alignments", catalogCurriculumIdValue, alignmentGradeLevelIdValue],
    queryFn: () => learningContentService.listAlignments(undefined, catalogCurriculumIdValue, alignmentGradeLevelIdValue),
    enabled: Boolean(catalogCurriculumIdValue && alignmentGradeLevelIdValue) && canManage,
  });
  const curriculumGradeAlignments = (curriculumGradeAlignmentsQuery.data ?? []).filter((item) => alignmentSubjectObjectiveIds.has(item.objectiveId));
  const objectiveGraphQuery = useQuery({
    queryKey: ["school-admin", "objective-prerequisite-graph"],
    queryFn: () => learningContentService.listPrerequisites(),
    enabled: canManage,
  });
  const objectiveGraphEdges = objectiveGraphQuery.data ?? [];
  const objectiveGraphObjectiveIdValue = objectiveGraphObjectiveId && alignmentObjectives.some((item) => item.id === objectiveGraphObjectiveId)
    ? objectiveGraphObjectiveId : alignmentObjectives[0]?.id ?? "";
  const objectiveGraphCurrentPrerequisites = objectiveGraphEdges.filter((item) => item.objectiveId === objectiveGraphObjectiveIdValue);
  const objectiveGraphSelectedObjective = alignmentObjectives.find((item) => item.id === objectiveGraphObjectiveIdValue);
  const objectiveGraphSelectedTopic = objectiveGraphSelectedObjective
    ? objectiveTopicById.get(objectiveGraphSelectedObjective.topicId) : undefined;
  const objectiveGraphSelectedSubjectId = objectiveGraphSelectedTopic
    ? skillById.get(objectiveGraphSelectedTopic.skillId)?.subjectId : undefined;
  const objectiveGraphPrerequisiteIdValue = objectiveGraphPrerequisiteId && alignmentObjectives.some((item) => item.id === objectiveGraphPrerequisiteId)
    ? objectiveGraphPrerequisiteId : "";
  const objectiveGraphCandidates = alignmentObjectives.filter((item) => {
    const topic = objectiveTopicById.get(item.topicId);
    const subjectId = topic ? skillById.get(topic.skillId)?.subjectId : undefined;
    return subjectId === objectiveGraphSelectedSubjectId &&
      item.id !== objectiveGraphObjectiveIdValue &&
      !objectiveGraphCurrentPrerequisites.some((edge) => edge.prerequisiteObjectiveId === item.id);
  });
  const objectiveGraphLabel = (objectiveId: string) => {
    const objective = alignmentObjectives.find((item) => item.id === objectiveId);
    if (!objective) return objectiveId;
    const topic = objectiveTopicById.get(objective.topicId);
    const skill = topic ? skillById.get(topic.skillId) : undefined;
    const subject = skill ? subjects.find((item) => item.id === skill.subjectId) : undefined;
    return [subject ? displaySchoolSubjectName(subject.name) : undefined, objective.code, objective.name].filter(Boolean).join(" · ");
  };
  const linkedCatalogSubjectIds = new Set(catalogCurriculumSubjects.map((item) => item.subjectId));
  const subjectsAvailableForCurriculum = subjects.filter((item) => !linkedCatalogSubjectIds.has(item.id));
  const allClassGroups = workspace?.classGroups ?? [];
  const academicYearId = selectedAcademicYearId && academicYears.some((year) => year.id === selectedAcademicYearId)
    ? selectedAcademicYearId
    : academicYears[0]?.id ?? "";
  const selectedYear = academicYears.find((year) => year.id === academicYearId);
  const classGroups = allClassGroups.filter((group) => group.academicYearId === academicYearId);
  const classGroupId = selectedClassGroupId && classGroups.some((group) => group.id === selectedClassGroupId)
    ? selectedClassGroupId
    : classGroups[0]?.id ?? "";

  const termsQuery = useQuery({
    queryKey: ["school-admin", "terms", organizationId, academicYearId],
    queryFn: () => learningAcademicService.listTerms(organizationId, academicYearId),
    enabled: Boolean(organizationId && academicYearId) && canManage,
  });
  const terms = termsQuery.data ?? [];

  const classCurriculumId = classForm.curriculumId || curricula[0]?.id || "";
  const gradeLevelsQuery = useQuery({
    queryKey: ["school-admin", "grade-levels", classCurriculumId],
    queryFn: () => learningAcademicService.listGradeLevels(classCurriculumId),
    enabled: Boolean(classCurriculumId) && canManage,
  });
  const gradeLevels = gradeLevelsQuery.data ?? [];
  const classGradeLevelId = classForm.gradeLevelId || gradeLevels[0]?.id || "";

  const selectedClassGroup = classGroups.find((group) => group.id === classGroupId);
  const curriculumSubjectsQuery = useQuery({
    queryKey: ["school-admin", "curriculum-subjects", organizationId, selectedClassGroup?.curriculumId],
    queryFn: () => learningAcademicService.listCurriculumSubjects(selectedClassGroup!.curriculumId),
    enabled: Boolean(organizationId && selectedClassGroup?.curriculumId) && canManage,
  });
  const curriculumSubjectIds = new Set(
    (curriculumSubjectsQuery.data ?? []).filter((item) => item.status === "active").map((item) => item.subjectId),
  );

  const classSubjectsQuery = useQuery({
    queryKey: ["school-admin", "class-subjects", organizationId, classGroupId],
    queryFn: () => learningAcademicService.listClassSubjects(organizationId, classGroupId),
    enabled: Boolean(organizationId && classGroupId) && canManage,
  });
  const classSubjects = classSubjectsQuery.data ?? [];
  const activeClassSubjects = classSubjects.filter((item) => item.status === "active");

  const rosterQuery = useQuery({
    queryKey: ["school-admin", "roster", organizationId, classGroupId],
    queryFn: () => learningEnrollmentService.listClassMembers(classGroupId, true),
    enabled: Boolean(organizationId && classGroupId) && canManage,
  });
  const roster = rosterQuery.data ?? [];
  const rosterUserIds = [...new Set(roster.map((member) => member.userId))];
  const rosterUsersQuery = useQuery({
    queryKey: ["school-admin", "roster-users", user?.tenantId, rosterUserIds.join(",")],
    queryFn: () => learningSchoolAdminService.listUsersByIds(user!.tenantId, rosterUserIds),
    enabled: Boolean(user?.tenantId && rosterUserIds.length) && canManage,
  });
  const activeStudents = roster.filter((member) => member.membershipType === "student" && member.status === "active");
  const exportAttendance = () => {
    const selectedClass = allClassGroups.find((group) => group.id === classGroupId);
    const rows = [
      ["school", organizations.find((item) => item.id === organizationId)?.name ?? "", "class", selectedClass?.name ?? "", "date", attendanceDate],
      ["student_name", "student_email", "status", "note"],
      ...activeStudents.map((student) => {
        const account = userById.get(student.userId);
        return [account?.name ?? t("schoolAdmin.studentAccountFallback"), account?.email ?? student.userId, getAttendanceStatus(student.userId), getAttendanceNote(student.userId)];
      }),
    ];
    const safeClass = (selectedClass?.code || selectedClass?.name || "class").replace(/[^a-z0-9_-]+/gi, "-");
    downloadAttendanceCsv(`attendance-${safeClass}-${attendanceDate}.csv`, rows);
  };
  const attendanceContextKey = `${organizationId}:${classGroupId}:${attendanceDate}`;
  const attendanceQuery = useQuery({
    queryKey: ["school-admin", "attendance", organizationId, classGroupId, attendanceDate],
    queryFn: () => learningAttendanceService.getRegister(organizationId, classGroupId, attendanceDate),
    enabled: Boolean(organizationId && classGroupId && attendanceDate) && canManage,
  });
  const attendanceHistoryQuery = useQuery({
    queryKey: ["school-admin", "attendance-history", organizationId, classGroupId, historyStartDate, historyEndDate],
    queryFn: () => learningAttendanceService.getHistory(organizationId, classGroupId, historyStartDate, historyEndDate),
    enabled: Boolean(organizationId && classGroupId && historyStartDate && historyEndDate && historyStartDate <= historyEndDate) && canManage,
  });
  const organizationAttendanceHistoryQuery = useQuery({
    queryKey: ["school-admin", "organization-attendance-history", organizationId, historyStartDate, historyEndDate],
    queryFn: () => learningAttendanceService.getSchoolWideHistory(organizationId, historyStartDate, historyEndDate),
    enabled: Boolean(organizationId && historyStartDate && historyEndDate && historyStartDate <= historyEndDate) && canManage,
  });
  const exportOrganizationAttendanceHistory = (rows: SchoolAttendanceReportRow[]) => {
    const rowsByClass = new Map(allClassGroups.map((group) => [group.id, group]));
    const schoolName = organizations.find((org) => org.id === organizationId)?.name ?? "";
    downloadAttendanceCsv(`school-attendance-${historyStartDate}-to-${historyEndDate}.csv`, [
      ["school", schoolName, "from", historyStartDate, "to", historyEndDate],
      ["class_code", "class_name", "date", "present", "absent", "late", "excused", "marked"],
      ...rows.map((row) => {
        const group = rowsByClass.get(row.classGroupId);
        return [row.classCode || group?.code || row.classGroupId, row.className || group?.name || "Class", row.attendanceDate, String(row.presentCount), String(row.absentCount), String(row.lateCount), String(row.excusedCount), String(row.markedCount)];
      }),
    ]);
  };

  const exportAttendanceHistory = (rows: LearningAttendanceHistoryRow[]) => {
    const className = classGroups.find((group) => group.id === classGroupId)?.name ?? "class";
    const safeClass = className.trim().replace(/[^a-z0-9-_]+/gi, "-").replace(/^-+|-+$/g, "") || "class";
    downloadAttendanceCsv(`attendance-history-${safeClass}-${historyStartDate}-to-${historyEndDate}.csv`, [
      ["school", "class", "date", "present", "absent", "late", "excused", "marked"],
      ...rows.map((row) => [organizations.find((org) => org.id === organizationId)?.name ?? "", className, row.date, String(row.present), String(row.absent), String(row.late), String(row.excused), String(row.marked)]),
    ]);
  };

  const savedAttendance = attendanceQuery.data;
  const attendanceStatuses = attendanceDraft.contextKey === attendanceContextKey ? attendanceDraft.statuses : {};
  const attendanceNotes = attendanceDraft.contextKey === attendanceContextKey ? attendanceDraft.notes : {};
  const getAttendanceStatus = (studentId: string): LearningAttendanceStatus => attendanceStatuses[studentId] ?? savedAttendance?.statusByStudentId[studentId] ?? "unmarked";
  const getAttendanceNote = (studentId: string): string => attendanceNotes[studentId] ?? savedAttendance?.noteByStudentId[studentId] ?? "";

  const attendanceSummary = activeStudents.reduce((summary, student) => {
    summary[getAttendanceStatus(student.userId)] += 1;
    return summary;
  }, { present: 0, absent: 0, late: 0, excused: 0, unmarked: 0 } as Record<LearningAttendanceStatus, number>);

  const updateAttendanceDraft = (studentId: string, update: { status?: LearningAttendanceStatus; note?: string }) => {
    setAttendanceDraft((current) => {
      const base = current.contextKey === attendanceContextKey ? current : { contextKey: attendanceContextKey, statuses: {}, notes: {} };
      return {
        ...base,
        statuses: update.status === undefined ? base.statuses : { ...base.statuses, [studentId]: update.status },
        notes: update.note === undefined ? base.notes : { ...base.notes, [studentId]: update.note },
      };
    });
  };

  const eligibleUsersQuery = useQuery({
    queryKey: ["school-admin", "eligible-users", organizationId, user?.tenantId],
    queryFn: () => learningSchoolAdminService.listEligibleUsers(organizationId, user!.tenantId),
    enabled: Boolean(organizationId && user?.tenantId) && canManage,
  });
  const eligibleUsers = eligibleUsersQuery.data ?? [];
  const userById = new Map([...eligibleUsers, ...(rosterUsersQuery.data ?? [])].map((item) => [item.id, item]));
  const exportRoster = () => {
    const selectedClass = allClassGroups.find((group) => group.id === classGroupId);
    const rows = [
      ["school", organizations.find((item) => item.id === organizationId)?.name ?? "", "class", selectedClass?.name ?? ""],
      ["account_name", "email", "user_id", "class_role", "membership_status"],
      ...roster.map((member) => {
        const account = userById.get(member.userId);
        return [account?.name ?? "School account", account?.email ?? "", member.userId, member.membershipType, member.status];
      }),
    ];
    const safeClass = (selectedClass?.code || selectedClass?.name || "class").replace(/[^a-z0-9_-]+/gi, "-");
    downloadAttendanceCsv(`roster-${safeClass}.csv`, rows);
  };
  const exportSchoolRosters = async () => {
    setActionError("");
    setActionNotice("");
    try {
      const classRosters = await Promise.all(classGroups.map(async (group) => ({
        group,
        members: await learningEnrollmentService.listClassMembers(group.id, true),
      })));
      const rows = [
        ["school", organizations.find((item) => item.id === organizationId)?.name ?? "", "academic_year", selectedYear?.name ?? ""],
        ["class_code", "class_name", "account_name", "email", "user_id", "class_role", "membership_status"],
        ...classRosters.flatMap(({ group, members }) => members.map((member) => {
          const account = userById.get(member.userId);
          return [group.code, group.name, account?.name ?? "School account", account?.email ?? "", member.userId, member.membershipType, member.status];
        })),
      ];
      const safeYear = (selectedYear?.code || selectedYear?.name || "academic-year").replace(/[^a-z0-9_-]+/gi, "-");
      downloadAttendanceCsv("school-rosters-" + safeYear + ".csv", rows);
      setActionNotice("Exported " + classRosters.reduce((total, item) => total + item.members.length, 0) + " class memberships across " + classRosters.length + " classes, including inactive memberships.");
    } catch (error) {
      setActionError("School roster export failed: " + errorText(error));
    }
  };
  const existingMembershipKeys = new Set(roster.map((item) => item.userId + ":" + item.membershipType));
  const addableUsers = eligibleUsers.filter((item) => !existingMembershipKeys.has(item.id + ":" + membershipType));
  const availableSubjects = subjects.filter((subject) =>
    curriculumSubjectIds.has(subject.id) && !classSubjects.some((item) => item.subjectId === subject.id),
  );

  const saveMutation = useMutation({
    mutationFn: (action: () => Promise<unknown>) => action(),
    onSuccess: async () => {
      setActionError("");
      setActionNotice("Changes saved successfully.");
      await queryClient.invalidateQueries({ queryKey: ["school-admin"] });
    },
    onError: (error) => { setActionNotice(""); setActionError(errorText(error)); },
  });
  const submitAttendanceMutation = useMutation({
    mutationFn: (sessionId: string) => learningAttendanceService.submitRegister(sessionId),
    onSuccess: async () => {
      setActionError("");
      setActionNotice("Attendance register submitted successfully.");
      await queryClient.invalidateQueries({ queryKey: ["school-admin"] });
    },
    onError: (error) => { setActionNotice(""); setActionError(errorText(error)); },
  });

  const submitNewGradeLevel = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = newGradeForm.code.trim().toUpperCase();
    const name = newGradeForm.name.trim();
    const sequenceNo = Number(newGradeForm.sequenceNo);
    if (!catalogCurriculumIdValue || !code || !name || !Number.isInteger(sequenceNo) || sequenceNo < 1) {
      setActionError("Choose a curriculum and enter a grade code, name, and positive whole-number sequence.");
      return;
    }
    if (catalogGradeLevels.some((item) => item.code.toUpperCase() === code || item.sequenceNo === sequenceNo)) {
      setActionError("That grade code or sequence number is already used in this curriculum.");
      return;
    }
    try {
      await saveMutation.mutateAsync(() => learningAcademicService.createGradeLevel({
        curriculumId: catalogCurriculumIdValue, code, name, sequenceNo, description: newGradeForm.description,
      }));
      setNewGradeForm({ code: "", name: "", sequenceNo: String(sequenceNo + 1), description: "" });
      setActionNotice("Grade level added to the selected curriculum.");
    } catch { /* The mutation displays the failure above the forms. */ }
  };

  const submitObjectiveAlignment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const sequenceNo = Number(alignmentForm.sequenceNo);
    if (!catalogCurriculumIdValue || !alignmentGradeLevelIdValue || !alignmentSubjectIdValue || !alignmentForm.objectiveId || !Number.isInteger(sequenceNo) || sequenceNo < 1) {
      setActionError("Choose a curriculum, grade, subject, learning objective, and positive whole-number sequence.");
      return;
    }
    if (curriculumGradeAlignmentsQuery.isError || alignmentKnowledgeQuery.isError) {
      setActionError("Refresh the curriculum alignment data before saving.");
      return;
    }
    if ((curriculumGradeAlignmentsQuery.data ?? []).some((item) => item.objectiveId === alignmentForm.objectiveId)) {
      setActionError("This learning objective is already aligned to the selected curriculum grade.");
      return;
    }
    try {
      await saveMutation.mutateAsync(() => learningContentService.createAlignment({
        objectiveId: alignmentForm.objectiveId,
        curriculumId: catalogCurriculumIdValue,
        gradeLevelId: alignmentGradeLevelIdValue,
        sequenceNo,
        required: alignmentForm.required,
        notes: alignmentForm.notes,
      }));
      setAlignmentForm({ objectiveId: "", sequenceNo: String(sequenceNo + 1), required: true, notes: "" });
      setActionNotice("Learning objective aligned to the selected curriculum grade.");
    } catch { /* The mutation displays the failure above the forms. */ }
  };

  const submitObjectivePrerequisite = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!objectiveGraphObjectiveIdValue || !objectiveGraphPrerequisiteIdValue || objectiveGraphObjectiveIdValue === objectiveGraphPrerequisiteIdValue) {
      setActionError("Choose two different learning objectives.");
      return;
    }
    if (objectiveGraphQuery.isError || alignmentKnowledgeQuery.isError) {
      setActionError("Refresh the objective graph before saving.");
      return;
    }
    const selectedPrerequisite = alignmentObjectives.find((item) => item.id === objectiveGraphPrerequisiteIdValue);
    const prerequisiteTopic = selectedPrerequisite ? objectiveTopicById.get(selectedPrerequisite.topicId) : undefined;
    const prerequisiteSubjectId = prerequisiteTopic ? skillById.get(prerequisiteTopic.skillId)?.subjectId : undefined;
    if (!objectiveGraphSelectedSubjectId || prerequisiteSubjectId !== objectiveGraphSelectedSubjectId) {
      setActionError("A prerequisite must belong to the same subject as the selected learning objective.");
      return;
    }
    if (objectiveGraphCurrentPrerequisites.some((item) => item.prerequisiteObjectiveId === objectiveGraphPrerequisiteIdValue)) {
      setActionError("That prerequisite is already linked to this objective.");
      return;
    }
    try {
      await saveMutation.mutateAsync(() => learningContentService.addPrerequisite({
        objectiveId: objectiveGraphObjectiveIdValue,
        prerequisiteObjectiveId: objectiveGraphPrerequisiteIdValue,
      }));
      setObjectiveGraphPrerequisiteId("");
      setActionNotice("Objective prerequisite added.");
    } catch { /* The shared mutation displays the failure. */ }
  };

  const removeObjectivePrerequisite = async (prerequisiteObjectiveId: string) => {
    try {
      await saveMutation.mutateAsync(() => learningContentService.removePrerequisite(objectiveGraphObjectiveIdValue, prerequisiteObjectiveId));
      setActionNotice("Objective prerequisite removed.");
    } catch { /* The shared mutation displays the failure. */ }
  };

  const submitNewSubject = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = newSubjectForm.code.trim().toUpperCase();
    const name = newSubjectForm.name.trim();
    if (!code || !name) {
      setActionError("Enter both a subject code and subject name.");
      return;
    }
    if (subjects.some((item) => item.code.toUpperCase() === code || item.name.trim().toLowerCase() === name.toLowerCase())) {
      setActionError("A subject with that code or name already exists.");
      return;
    }
    try {
      const created = await saveMutation.mutateAsync(() => learningAcademicService.createSubject({
        code, name, description: newSubjectForm.description,
      })) as { id: string };
      setNewSubjectForm({ code: "", name: "", description: "" });
      setCatalogSubjectId(created.id);
      setActionNotice("Subject created. Select a curriculum below to include it in that curriculum.");
    } catch { /* The mutation displays the failure above the forms. */ }
  };

  const addCatalogSubjectToCurriculum = async () => {
    if (!catalogCurriculumIdValue || !catalogSubjectId || linkedCatalogSubjectIds.has(catalogSubjectId)) return;
    try {
      await saveMutation.mutateAsync(() => learningAcademicService.addSubjectToCurriculum({
        curriculumId: catalogCurriculumIdValue,
        subjectId: catalogSubjectId,
      }));
      setCatalogSubjectId("");
      setActionNotice("Subject added to the selected curriculum.");
    } catch { /* The mutation displays the failure above the forms. */ }
  };

  const submitYear = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!organizationId || !yearForm.name.trim() || !yearForm.code.trim() || !yearForm.startsOn || !yearForm.endsOn) {
      setActionError("Complete every required academic-year field.");
      return;
    }
    if (yearForm.endsOn < yearForm.startsOn) {
      setActionError("The academic-year end date must be on or after the start date.");
      return;
    }
    const values = {
      organizationId,
      name: yearForm.name.trim(),
      code: yearForm.code.trim(),
      startsOn: yearForm.startsOn,
      endsOn: yearForm.endsOn,
      status: yearForm.status,
    };
    const wasEditing = Boolean(editingYearId);
    try {
      const saved = await saveMutation.mutateAsync(() => wasEditing
        ? learningAcademicService.updateAcademicYear(editingYearId, values)
        : learningAcademicService.createAcademicYear(values));
      if (!wasEditing) setSelectedAcademicYearId((saved as LearningAcademicYear).id);
      setEditingYearId("");
      setYearForm(emptyYearForm);
    } catch { /* The mutation exposes the actionable error above the forms. */ }
  };

  const submitTerm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!organizationId || !academicYearId || !termForm.name.trim() || !termForm.code.trim() || !termForm.startsOn || !termForm.endsOn) {
      setActionError("Complete every required term field.");
      return;
    }
    const sequenceNo = Number(termForm.sequenceNo);
    if (!Number.isInteger(sequenceNo) || sequenceNo < 1) {
      setActionError("Term sequence must be a positive whole number.");
      return;
    }
    if (termForm.endsOn < termForm.startsOn) {
      setActionError("The term end date must be on or after the start date.");
      return;
    }
    if (selectedYear && (termForm.startsOn < selectedYear.startsOn || termForm.endsOn > selectedYear.endsOn)) {
      setActionError("Term dates must fall within " + selectedYear.name + ".");
      return;
    }
    const values = {
      organizationId,
      academicYearId,
      name: termForm.name.trim(),
      code: termForm.code.trim(),
      sequenceNo,
      startsOn: termForm.startsOn,
      endsOn: termForm.endsOn,
      status: termForm.status,
    };
    const wasEditing = Boolean(editingTermId);
    try {
      await saveMutation.mutateAsync(() => wasEditing
        ? learningAcademicService.updateTerm(editingTermId, values)
        : learningAcademicService.createTerm(values));
      setEditingTermId("");
      setTermForm(emptyTermForm);
    } catch { /* The mutation exposes the actionable error above the forms. */ }
  };

  const bulkAddMembers = async () => {
    if (!user || !organizationId || !classGroupId || selectedUserIds.length === 0) return;
    const selectedIds = selectedUserIds.filter((id) => addableUsers.some((candidate) => candidate.id === id));
    if (!selectedIds.length) {
      setSelectedUserIds([]);
      setActionError("Select at least one account that is not already assigned this class role.");
      return;
    }
    setActionError("");
    setActionNotice("");
    try {
      const results = await saveMutation.mutateAsync(() => Promise.allSettled(selectedIds.map((userId) =>
        learningEnrollmentService.addMember({
          tenantId: user.tenantId, organizationId, classGroupId, userId,
          membershipType, status: "active",
        }),
      ))) as PromiseSettledResult<unknown>[];
      const succeeded = results.filter((result) => result.status === "fulfilled").length;
      const failedIds = selectedIds.filter((_, index) => results[index].status === "rejected");
      setSelectedUserIds(failedIds);
      setActionNotice(`${succeeded} ${membershipType}${succeeded === 1 ? "" : "s"} added to the class${failedIds.length ? `; ${failedIds.length} failed and remain selected for retry.` : "."}`);
    } catch (error) {
      setActionError(errorText(error));
    }
  };

  const submitClass = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!organizationId || !academicYearId || !classCurriculumId || !classGradeLevelId || !classForm.code.trim() || !classForm.name.trim()) {
      setActionError("Complete every required class field.");
      return;
    }
    const values = {
      organizationId,
      academicYearId,
      curriculumId: classCurriculumId,
      gradeLevelId: classGradeLevelId,
      code: classForm.code.trim(),
      name: classForm.name.trim(),
      status: classForm.status,
    };
    const wasEditing = Boolean(editingClassId);
    try {
      const saved = await saveMutation.mutateAsync(() => wasEditing
        ? learningAcademicService.updateClassGroup(editingClassId, values)
        : learningAcademicService.createClassGroup(values));
      if (!wasEditing) { setSelectedClassGroupId((saved as LearningClassGroup).id); setSelectedUserIds([]); }
      setEditingClassId("");
      setClassForm(emptyClassForm);
    } catch { /* The mutation exposes the actionable error above the forms. */ }
  };

  const editYear = (year: LearningAcademicYear) => {
    setSelectedAcademicYearId(year.id);
    setYearForm({ name: year.name, code: year.code, startsOn: year.startsOn, endsOn: year.endsOn, status: year.status });
    setEditingYearId(year.id);
    setActionError("");
    setActionNotice("");
  };

  const editTerm = (term: LearningTerm) => {
    setTermForm({ name: term.name, code: term.code, sequenceNo: String(term.sequenceNo), startsOn: term.startsOn, endsOn: term.endsOn, status: term.status });
    setEditingTermId(term.id);
    setActionError("");
    setActionNotice("");
  };

  const editClass = (group: LearningClassGroup) => {
    setSelectedClassGroupId(group.id);
    setSelectedUserIds([]);
    setClassForm({ curriculumId: group.curriculumId, gradeLevelId: group.gradeLevelId, code: group.code, name: group.name, status: group.status });
    setEditingClassId(group.id);
    setActionError("");
    setActionNotice("");
  };

  if (authLoading || authorization.loading) {
    return <div className="mx-auto max-w-7xl p-8"><div className="h-32 animate-pulse rounded-2xl bg-slate-200" /></div>;
  }
  if (!user) return <div className="mx-auto max-w-4xl p-8">{t("schoolSetup.signIn")}</div>;
  if (!canManage) return <div className="mx-auto max-w-4xl rounded-2xl border border-amber-200 bg-amber-50 p-8 text-amber-950"><h1 className="text-xl font-semibold">{t("schoolAdmin.accessRequired")}</h1><p className="mt-2 text-sm">{t("schoolSetup.permissionDescription")}</p><Link className="mt-4 inline-block text-sm font-semibold underline" to="/teacher">{t("learning.teacherWorkspace")}</Link></div>;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex justify-end"><LearningLanguageSelector compact /></div>
      <header className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-indigo-950 to-teal-900 p-5 text-white shadow-xl shadow-indigo-950/10 sm:p-7 lg:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-20 -z-10 h-64 w-64 rounded-full border-[28px] border-white/[0.05]" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 right-1/3 -z-10 h-56 w-56 rounded-full bg-teal-400/10 blur-3xl" />
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-start gap-4">
            <div className="hidden h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 shadow-inner sm:flex"><School size={28} strokeWidth={1.7} /></div>
            <div className="min-w-0">
              <p className="inline-flex items-center gap-2 rounded-full border border-teal-200/20 bg-teal-300/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.16em] text-teal-100"><GraduationCap size={14} /> E&P Learning · {t("schoolAdmin.setup")}</p>
              <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">{t("schoolAdmin.setup")}</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-indigo-100/90">{t("schoolSetup.description")}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/school-admin/analytics" className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15"><CalendarDays size={16} /> {t("schoolSetup.analytics")}</Link>
            <Link to="/school-admin/admissions" className="rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15">{t("schoolAdmin.newAdmissions")}</Link>
            <Link to="/school-admin/timetable" className="rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15">{t("schoolSetup.timetable")}</Link>
            <Link to="/calendar" className="rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15">{t("learning.schoolCalendar")}</Link>
            <Link to="/school-admin/attendance-report" className="rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15">{t("schoolSetup.attendanceReport")}</Link>
            <Link to="/school-admin/parents" className="rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15">{t("learning.parentLinks")}</Link>
            <Link to="/school-admin/announcements" className="rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15">{t("learning.announcements")}</Link>
            <Link to="/school-admin/staff" className="rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15">{t("schoolAdmin.staffDirectory")}</Link>
            <Link to="/school-admin/teacher-leave" className="rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15">{t("teacherLeave.title")}</Link>
            <Link to="/teacher" className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-indigo-950 transition hover:bg-teal-50"><BookOpen size={16} /> {t("learning.teacherWorkspace")}</Link>
          </div>
        </div>
        <div className="mt-6 grid gap-4 border-t border-white/15 pt-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <label className="block max-w-2xl text-sm font-semibold text-indigo-100">{t("schoolAdmin.schoolOrganization")}
            <select className="mt-2 w-full rounded-xl border border-white/20 bg-slate-950/30 px-3.5 py-3 text-sm font-medium text-white outline-none transition focus:border-teal-300 focus:ring-2 focus:ring-teal-300/25" value={organizationId} onChange={(event) => { setSelectedOrganizationId(event.target.value); setSelectedAcademicYearId(""); setSelectedClassGroupId(""); setSelectedUserIds([]); setEditingYearId(""); setEditingTermId(""); setEditingClassId(""); setYearForm(emptyYearForm); setTermForm(emptyTermForm); setClassForm(emptyClassForm); setActionError(""); setActionNotice(""); }}>
              {organizations.map((organization) => <option key={organization.id} value={organization.id} className="bg-white text-slate-900">{organization.name} ({organization.code})</option>)}
            </select>
          </label>
          <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.07] px-4 py-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-300/15 text-teal-100"><Users size={20} /></div>
            <div><p className="text-xs font-medium text-indigo-100">{t("schoolSetup.selectedAcademicYear")}</p><p className="mt-0.5 text-sm font-bold">{selectedYear ? academicDisplayName(selectedYear.name) : t("schoolSetup.chooseAcademicYear")}</p></div>
          </div>
        </div>
      </header>

      {workspace && organizationId && (
        <section aria-label={t("schoolSetup.schoolOverview")} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[
            { label: t("schoolSetup.academicYears"), value: academicYears.length, detail: `${academicYears.filter((year) => year.status === "active").length} ${t("schoolAdmin.active")}` },
            { label: t("schoolSetup.termsInSelectedYear"), value: termsQuery.isPending ? "…" : terms.length, detail: `${terms.filter((term) => term.status === "active").length} ${t("schoolAdmin.active")}` },
            { label: t("schoolSetup.classesInSelectedYear"), value: classGroups.length, detail: `${classGroups.filter((group) => group.status === "active").length} ${t("schoolAdmin.active")}` },
            { label: t("schoolSetup.activeSubjectsSelectedClass"), value: classSubjectsQuery.isPending ? "…" : activeClassSubjects.length, detail: classGroupId ? (classGroups.find((group) => group.id === classGroupId)?.name ?? t("schoolSetup.selectedClass")) : t("schoolSetup.noClassSelected") },
            { label: t("schoolSetup.activeStudentsSelectedClass"), value: rosterQuery.isPending ? "…" : roster.filter((member) => member.status === "active" && member.membershipType === "student").length, detail: classGroupId ? t("schoolSetup.currentClassRoster") : t("schoolSetup.noClassSelected") },
            { label: t("schoolSetup.activeTeachersSelectedClass"), value: rosterQuery.isPending ? "…" : roster.filter((member) => member.status === "active" && member.membershipType === "teacher").length, detail: classGroupId ? t("schoolSetup.currentClassRoster") : t("schoolSetup.noClassSelected") },
          ].map((item) => (
            <div key={item.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-sm font-medium text-slate-500">{item.label}</p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-slate-950">{item.value}</p>
              <p className="mt-1 text-xs text-slate-500">{item.detail}</p>
            </div>
          ))}
        </section>
      )}

      {actionError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><div className="flex items-start justify-between gap-3"><p>{actionError}</p><button type="button" className="font-semibold" onClick={() => setActionError("")}>{t("schoolSetup.dismiss")}</button></div></div>}
      {actionNotice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"><div className="flex items-start justify-between gap-3"><p>{actionNotice}</p><button type="button" className="font-semibold" onClick={() => setActionNotice("")}>{t("schoolSetup.dismiss")}</button></div></div>}
      {termsQuery.isError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{t("schoolSetup.termsLoadError")} <button type="button" className="font-semibold underline" onClick={() => void termsQuery.refetch()}>{t("schoolAdmin.tryAgain")}</button></div>}
      {classSubjectsQuery.isError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{t("schoolSetup.classSubjectsLoadError")} <button type="button" className="font-semibold underline" onClick={() => void classSubjectsQuery.refetch()}>{t("schoolAdmin.tryAgain")}</button></div>}
      {curriculumSubjectsQuery.isError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">Curriculum subjects could not be loaded. Retry before assigning subjects. <button type="button" className="font-semibold underline" onClick={() => void curriculumSubjectsQuery.refetch()}>{t("schoolAdmin.tryAgain")}</button></div>}
      {rosterQuery.isError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{t("schoolSetup.rosterLoadError")} <button type="button" className="font-semibold underline" onClick={() => void rosterQuery.refetch()}>{t("schoolAdmin.tryAgain")}</button></div>}
      {eligibleUsersQuery.isError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{t("schoolSetup.accountsLoadError")} <button type="button" className="font-semibold underline" onClick={() => void eligibleUsersQuery.refetch()}>{t("schoolAdmin.tryAgain")}</button></div>}
      {rosterUsersQuery.isError && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{t("schoolSetup.rosterDetailsLoadError")} <button type="button" className="font-semibold underline" onClick={() => void rosterUsersQuery.refetch()}>{t("schoolSetup.retryAccountLookup")}</button></div>}
      {organizationsQuery.isPending && <div className="rounded-xl bg-white p-5 text-sm text-slate-500">{t("schoolSetup.loadingSchools")}</div>}
      {organizationsQuery.isError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">{t("schoolSetup.schoolMembershipLoadError")} <button type="button" className="font-semibold underline" onClick={() => void organizationsQuery.refetch()}>{t("schoolAdmin.tryAgain")}</button></div>}
      {!organizationsQuery.isPending && !organizationsQuery.isError && !organizations.length && <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">{t("schoolSetup.noActiveOrganization")}</div>}

      {organizationId && (
        <>
          {workspaceQuery.isPending && <div className="h-40 animate-pulse rounded-2xl bg-slate-200" />}
          {workspaceQuery.isError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">{t("schoolSetup.academicSetupLoadError")} <button type="button" className="font-semibold underline" onClick={() => void workspaceQuery.refetch()}>{t("schoolAdmin.tryAgain")}</button></div>}
          {workspace && (
            <>
              <Section title={ui("Curriculum grade levels", "ระดับชั้นในหลักสูตร")} description={ui("Define the grades or year levels available in each curriculum. These become the grade choices when creating school classes.", "กำหนดระดับชั้นหรือระดับปีที่เปิดสอนในแต่ละหลักสูตร เพื่อใช้เป็นตัวเลือกระดับชั้นเมื่อสร้างห้องเรียน")}>
                <div className="grid gap-5 lg:grid-cols-2">
                  <div className="space-y-3 rounded-xl border border-slate-200 p-4">
                    <h3 className="font-semibold text-slate-900">{ui("Grades in this curriculum", "ระดับชั้นในหลักสูตรนี้")}</h3>
                    <Field label={ui("Curriculum", "หลักสูตร")}><select className={fieldClass} value={catalogCurriculumIdValue} onChange={(event) => { setCatalogCurriculumId(event.target.value); setNewGradeForm({ code: "", name: "", sequenceNo: "1", description: "" }); }}><option value="">{ui("Choose curriculum", "เลือกหลักสูตร")}</option>{curricula.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select></Field>
                    {catalogGradeLevelsQuery.isError && <p role="alert" className="text-sm text-red-700">{ui("Grade levels could not be loaded.", "ไม่สามารถโหลดระดับชั้นได้")} <button type="button" className="font-semibold underline" onClick={() => void catalogGradeLevelsQuery.refetch()}>{ui("Try again", "ลองอีกครั้ง")}</button></p>}
                    {catalogGradeLevelsQuery.isPending ? <p className="text-sm text-slate-500">{ui("Loading grade levels…", "กำลังโหลดระดับชั้น…")}</p> : <div className="space-y-2">{catalogGradeLevels.map((item) => <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2"><span className="text-sm font-medium text-slate-800">{item.sequenceNo}. {displaySchoolGradeName(item.name)}</span><span className="text-xs text-slate-500">{item.code}</span></div>)}{!catalogGradeLevelsQuery.isError && !catalogGradeLevels.length && <p className="text-sm text-slate-500">{ui("No grade levels are configured for this curriculum yet.", "ยังไม่ได้กำหนดระดับชั้นสำหรับหลักสูตรนี้")}</p>}</div>}
                  </div>
                  <form className="space-y-3 rounded-xl border border-slate-200 p-4" onSubmit={submitNewGradeLevel}>
                    <h3 className="font-semibold text-slate-900">{ui("Add a grade level", "เพิ่มระดับชั้น")}</h3>
                    <Field label={ui("Grade code", "รหัสระดับชั้น")}><input className={fieldClass} required maxLength={30} value={newGradeForm.code} onChange={(event) => setNewGradeForm((current) => ({ ...current, code: event.target.value.toUpperCase().replace(/\s+/g, "_") }))} placeholder="M1" /></Field>
                    <Field label={ui("Grade name", "ชื่อระดับชั้น")}><input className={fieldClass} required maxLength={100} value={newGradeForm.name} onChange={(event) => setNewGradeForm((current) => ({ ...current, name: event.target.value }))} placeholder={ui("Mathayom 1", "มัธยมศึกษาปีที่ 1")} /></Field>
                    <Field label={ui("Sequence number", "ลำดับ")}><input className={fieldClass} type="number" min="1" step="1" required value={newGradeForm.sequenceNo} onChange={(event) => setNewGradeForm((current) => ({ ...current, sequenceNo: event.target.value }))} /></Field>
                    <Field label={ui("Description (optional)", "คำอธิบาย (ไม่บังคับ)")}><textarea className={fieldClass} rows={2} maxLength={500} value={newGradeForm.description} onChange={(event) => setNewGradeForm((current) => ({ ...current, description: event.target.value }))} /></Field>
                    <button type="submit" className={buttonClass} disabled={!catalogCurriculumIdValue || catalogGradeLevelsQuery.isError || saveMutation.isPending}>{saveMutation.isPending ? ui("Saving…", "กำลังบันทึก…") : ui("Add grade level", "เพิ่มระดับชั้น")}</button>
                  </form>
                </div>
              </Section>

              <Section title={ui("Subject catalogue", "รายการรายวิชา")} description={ui("Create reusable subjects and include them in a curriculum before assigning them to classes.", "สร้างรายวิชาที่นำกลับมาใช้ได้ และเพิ่มลงในหลักสูตรก่อนกำหนดให้ห้องเรียน")}>
                <div className="grid gap-5 lg:grid-cols-2">
                  <form className="space-y-3 rounded-xl border border-slate-200 p-4" onSubmit={submitNewSubject}>
                    <h3 className="font-semibold text-slate-900">{ui("Create a global subject", "สร้างรายวิชากลาง")}</h3>
                    <Field label={ui("Subject code", "รหัสวิชา")}><input className={fieldClass} required maxLength={30} value={newSubjectForm.code} onChange={(event) => setNewSubjectForm((current) => ({ ...current, code: event.target.value.toUpperCase().replace(/\s+/g, "_") }))} placeholder="MATH" /></Field>
                    <Field label={ui("Subject name", "ชื่อวิชา")}><input className={fieldClass} required maxLength={100} value={newSubjectForm.name} onChange={(event) => setNewSubjectForm((current) => ({ ...current, name: event.target.value }))} placeholder={ui("Mathematics", "คณิตศาสตร์")} /></Field>
                    <Field label={ui("Description (optional)", "คำอธิบาย (ไม่บังคับ)")}><textarea className={fieldClass} rows={2} maxLength={500} value={newSubjectForm.description} onChange={(event) => setNewSubjectForm((current) => ({ ...current, description: event.target.value }))} /></Field>
                    <button type="submit" className={buttonClass} disabled={saveMutation.isPending || !newSubjectForm.code.trim() || !newSubjectForm.name.trim()}>{saveMutation.isPending ? ui("Saving…", "กำลังบันทึก…") : ui("Create subject", "สร้างรายวิชา")}</button>
                  </form>
                  <div className="space-y-3 rounded-xl border border-slate-200 p-4">
                    <h3 className="font-semibold text-slate-900">{ui("Add a subject to a curriculum", "เพิ่มรายวิชาในหลักสูตร")}</h3>
                    <Field label={ui("Curriculum", "หลักสูตร")}><select className={fieldClass} value={catalogCurriculumIdValue} onChange={(event) => { setCatalogCurriculumId(event.target.value); setCatalogSubjectId(""); }}><option value="">{ui("Choose curriculum", "เลือกหลักสูตร")}</option>{curricula.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select></Field>
                    <div className="flex flex-wrap gap-2">
                      <select aria-label={ui("Subject to include in curriculum", "รายวิชาที่ต้องการเพิ่มในหลักสูตร")} className={fieldClass + " min-w-0 flex-1"} value={catalogSubjectId} onChange={(event) => setCatalogSubjectId(event.target.value)} disabled={!catalogCurriculumIdValue || catalogCurriculumSubjectsQuery.isPending || catalogCurriculumSubjectsQuery.isError}>
                        <option value="">{ui("Choose an existing subject", "เลือกรายวิชาที่มีอยู่")}</option>
                        {subjectsAvailableForCurriculum.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}
                      </select>
                      <button type="button" className={buttonClass} disabled={!catalogSubjectId || !catalogCurriculumIdValue || catalogCurriculumSubjectsQuery.isPending || catalogCurriculumSubjectsQuery.isError || saveMutation.isPending} onClick={() => void addCatalogSubjectToCurriculum()}>{saveMutation.isPending ? ui("Saving…", "กำลังบันทึก…") : ui("Add to curriculum", "เพิ่มลงในหลักสูตร")}</button>
                    </div>
                    {catalogCurriculumSubjectsQuery.isError && <p role="alert" className="text-sm text-red-700">{ui("Curriculum subjects could not be loaded.", "ไม่สามารถโหลดรายวิชาในหลักสูตรได้")} <button type="button" className="font-semibold underline" onClick={() => void catalogCurriculumSubjectsQuery.refetch()}>{ui("Try again", "ลองอีกครั้ง")}</button></p>}
                    <div className="space-y-2">
                      {catalogCurriculumSubjectsQuery.isPending ? <p className="text-sm text-slate-500">{ui("Loading curriculum subjects…", "กำลังโหลดรายวิชาในหลักสูตร…")}</p> : catalogCurriculumSubjects.map((item) => {
                        const subject = subjects.find((candidate) => candidate.id === item.subjectId);
                        return <div key={item.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm"><span className="font-medium text-slate-800">{displaySchoolSubjectName(subject?.name ?? item.name ?? ui("Subject", "วิชา"))} <span className="text-xs text-slate-500">({subject?.code ?? item.code ?? "—"})</span></span><span className="text-xs text-slate-500">{translateAcademicStatus(item.status)}</span></div>;
                      })}
                      {!catalogCurriculumSubjectsQuery.isPending && !catalogCurriculumSubjectsQuery.isError && !catalogCurriculumSubjects.length && <p className="text-sm text-slate-500">{ui("No subjects are linked to this curriculum yet.", "ยังไม่มีรายวิชาเชื่อมโยงกับหลักสูตรนี้")}</p>}
                    </div>
                  </div>
                </div>
              </Section>

              <Section title={ui("Curriculum learning-objective alignment", "การจัดจุดประสงค์การเรียนรู้ให้ตรงกับหลักสูตร")} description={ui("Map each subject's existing learning objectives to the grades where they are taught. These mappings are used to validate academic content and assessments.", "จับคู่จุดประสงค์การเรียนรู้ของแต่ละวิชากับระดับชั้นที่สอน เพื่อใช้ตรวจสอบเนื้อหาวิชาการและการประเมินผล")}>
                <div className="grid gap-5 xl:grid-cols-2">
                  <form className="space-y-3 rounded-xl border border-slate-200 p-4" onSubmit={submitObjectiveAlignment}>
                    <h3 className="font-semibold text-slate-900">{ui("Add an objective to a grade", "เพิ่มจุดประสงค์การเรียนรู้ให้ระดับชั้น")}</h3>
                    <Field label={ui("Curriculum", "หลักสูตร")}><select className={fieldClass} value={catalogCurriculumIdValue} onChange={(event) => { setCatalogCurriculumId(event.target.value); setAlignmentGradeLevelId(""); setAlignmentSubjectId(""); setAlignmentSkillId(""); setAlignmentTopicId(""); setAlignmentForm({ objectiveId: "", sequenceNo: "1", required: true, notes: "" }); }}><option value="">{ui("Choose curriculum", "เลือกหลักสูตร")}</option>{curricula.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select></Field>
                    <Field label={ui("Grade level", "ระดับชั้น")}><select className={fieldClass} value={alignmentGradeLevelIdValue} onChange={(event) => setAlignmentGradeLevelId(event.target.value)} disabled={!catalogGradeLevels.length}><option value="">{ui("Choose grade", "เลือกระดับชั้น")}</option>{catalogGradeLevels.map((item) => <option key={item.id} value={item.id}>{displaySchoolGradeName(item.name)} ({item.code})</option>)}</select></Field>
                    <Field label={ui("Subject", "วิชา")}><select className={fieldClass} value={alignmentSubjectIdValue} onChange={(event) => { setAlignmentSubjectId(event.target.value); setAlignmentSkillId(""); setAlignmentTopicId(""); setAlignmentForm((current) => ({ ...current, objectiveId: "" })); }} disabled={!catalogCurriculumSubjects.length}><option value="">{ui("Choose subject", "เลือกวิชา")}</option>{catalogCurriculumSubjects.map((item) => { const subject = subjects.find((candidate) => candidate.id === item.subjectId); return <option key={item.subjectId} value={item.subjectId}>{displaySchoolSubjectName(subject?.name ?? item.name ?? ui("Subject", "วิชา"))}</option>; })}</select></Field>
                    {alignmentKnowledgeQuery.isError && <p role="alert" className="text-sm text-red-700">{ui("Learning objectives could not be loaded.", "ไม่สามารถโหลดจุดประสงค์การเรียนรู้ได้")}  <button type="button" className="font-semibold underline" onClick={() => void alignmentKnowledgeQuery.refetch()}>{ui("Try again", "ลองอีกครั้ง")}</button></p>}
                    <Field label={ui("Skill", "ทักษะ")}><select className={fieldClass} value={alignmentSkillIdValue} onChange={(event) => { setAlignmentSkillId(event.target.value); setAlignmentTopicId(""); setAlignmentForm((current) => ({ ...current, objectiveId: "" })); }} disabled={!alignmentSubjectSkills.length}><option value="">{ui("Choose skill", "เลือกทักษะ")}</option>{alignmentSubjectSkills.map((item) => <option key={item.id} value={item.id}>{displaySchoolSubjectName(item.name)} ({item.code})</option>)}</select></Field>
                    <Field label={ui("Topic", "หัวข้อ")}><select className={fieldClass} value={alignmentTopicIdValue} onChange={(event) => { setAlignmentTopicId(event.target.value); setAlignmentForm((current) => ({ ...current, objectiveId: "" })); }} disabled={!alignmentSkillTopics.length}><option value="">{ui("Choose topic", "เลือกหัวข้อ")}</option>{alignmentSkillTopics.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select></Field>
                    <Field label={ui("Learning objective", "จุดประสงค์การเรียนรู้")}><select className={fieldClass} required value={alignmentForm.objectiveId} onChange={(event) => setAlignmentForm((current) => ({ ...current, objectiveId: event.target.value }))} disabled={!alignmentTopicObjectives.length}><option value="">{ui("Choose objective", "เลือกจุดประสงค์การเรียนรู้")}</option>{alignmentTopicObjectives.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}</select></Field>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label={ui("Sequence number", "ลำดับ")}><input className={fieldClass} type="number" min="1" step="1" required value={alignmentForm.sequenceNo} onChange={(event) => setAlignmentForm((current) => ({ ...current, sequenceNo: event.target.value }))} /></Field>
                      <label className="flex items-center gap-2 pt-7 text-sm font-medium text-slate-700"><input type="checkbox" checked={alignmentForm.required} onChange={(event) => setAlignmentForm((current) => ({ ...current, required: event.target.checked }))} /> {ui("Required learning objective", "จุดประสงค์การเรียนรู้ที่จำเป็น")}</label>
                    </div>
                    <Field label={ui("Notes (optional)", "หมายเหตุ (ไม่บังคับ)")}><textarea className={fieldClass} rows={2} maxLength={500} value={alignmentForm.notes} onChange={(event) => setAlignmentForm((current) => ({ ...current, notes: event.target.value }))} placeholder={ui("Teaching expectations or curriculum notes", "ความคาดหวังในการสอนหรือหมายเหตุของหลักสูตร")} /></Field>
                    <button type="submit" className={buttonClass} disabled={!catalogCurriculumIdValue || !alignmentGradeLevelIdValue || !alignmentSubjectIdValue || !alignmentForm.objectiveId || alignmentKnowledgeQuery.isError || curriculumGradeAlignmentsQuery.isError || saveMutation.isPending}>{saveMutation.isPending ? ui("Saving…", "กำลังบันทึก…") : ui("Align learning objective", "จัดจุดประสงค์การเรียนรู้")}</button>
                    {!catalogCurriculumSubjects.length && <p className="text-xs text-amber-700">{ui("Add at least one subject to this curriculum before aligning objectives.", "เพิ่มรายวิชาอย่างน้อยหนึ่งรายการในหลักสูตรนี้ก่อนจัดจุดประสงค์การเรียนรู้")}</p>}
                    {!alignmentSubjectSkills.length && alignmentSubjectIdValue && !alignmentKnowledgeQuery.isPending && <p className="text-xs text-amber-700">{ui("No skills are configured for this subject yet.", "ยังไม่ได้กำหนดทักษะสำหรับรายวิชานี้")}</p>}
                  </form>
                  <div className="space-y-3 rounded-xl border border-slate-200 p-4">
                    <div><h3 className="font-semibold text-slate-900">{ui("Aligned objectives", "จุดประสงค์การเรียนรู้ที่จัดแล้ว")}</h3><p className="mt-1 text-xs text-slate-500">{displaySchoolGradeName(catalogGradeLevels.find((item) => item.id === alignmentGradeLevelIdValue)?.name ?? ui("Select a grade", "เลือกระดับชั้น"))} · {displaySchoolSubjectName(subjects.find((item) => item.id === alignmentSubjectIdValue)?.name ?? ui("Select a subject", "เลือกรายวิชา"))}</p></div>
                    {curriculumGradeAlignmentsQuery.isError && <p role="alert" className="text-sm text-red-700">{ui("Grade alignments could not be loaded.", "ไม่สามารถโหลดการจัดจุดประสงค์ตามระดับชั้นได้")}  <button type="button" className="font-semibold underline" onClick={() => void curriculumGradeAlignmentsQuery.refetch()}>{ui("Try again", "ลองอีกครั้ง")}</button></p>}
                    {curriculumGradeAlignmentsQuery.isPending || alignmentKnowledgeQuery.isPending ? <p className="text-sm text-slate-500">{ui("Loading aligned objectives…", "กำลังโหลดจุดประสงค์การเรียนรู้ที่จัดแล้ว…")}</p> : curriculumGradeAlignments.map((item) => {
                      const objective = alignmentObjectives.find((candidate) => candidate.id === item.objectiveId);
                      return <div key={item.id} className="flex items-start justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2"><div><p className="text-sm font-medium text-slate-800">{objective ? objective.code + " — " + objective.name : item.objectiveId}</p>{item.notes && <p className="mt-1 text-xs text-slate-500">{item.notes}</p>}</div><span className="shrink-0 text-xs text-slate-500">{item.sequenceNo} · {item.required ? ui("Required", "จำเป็น") : ui("Optional", "ไม่บังคับ")}</span></div>;
                    })}
                    {!curriculumGradeAlignmentsQuery.isPending && !alignmentKnowledgeQuery.isPending && !curriculumGradeAlignmentsQuery.isError && !curriculumGradeAlignments.length && <p className="text-sm text-slate-500">{ui("No objectives are aligned for this subject and grade yet.", "ยังไม่มีการจัดจุดประสงค์การเรียนรู้สำหรับรายวิชาและระดับชั้นนี้")}</p>}
                  </div>
                </div>
              </Section>

              <Section title={ui("Objective prerequisite graph", "แผนผังความรู้พื้นฐานของจุดประสงค์การเรียนรู้")} description={ui("Define which learning objectives students should understand before progressing to another objective. Circular prerequisite chains are blocked by the database.", "กำหนดจุดประสงค์การเรียนรู้ที่นักเรียนควรเข้าใจก่อนเรียนหัวข้อถัดไป ระบบฐานข้อมูลจะป้องกันการกำหนดเงื่อนไขย้อนกลับเป็นวงจร")}>
                <div className="grid gap-5 xl:grid-cols-2">
                  <form className="space-y-3 rounded-xl border border-slate-200 p-4" onSubmit={submitObjectivePrerequisite}>
                    <h3 className="font-semibold text-slate-900">{ui("Add a prerequisite", "เพิ่มความรู้พื้นฐานที่จำเป็น")}</h3>
                    <Field label={ui("Learning objective", "จุดประสงค์การเรียนรู้")}><select className={fieldClass} required value={objectiveGraphObjectiveIdValue} onChange={(event) => { setObjectiveGraphObjectiveId(event.target.value); setObjectiveGraphPrerequisiteId(""); }} disabled={!alignmentObjectives.length}><option value="">{ui("Choose objective", "เลือกจุดประสงค์การเรียนรู้")}</option>{alignmentObjectives.map((item) => <option key={item.id} value={item.id}>{objectiveGraphLabel(item.id)}</option>)}</select></Field>
                    <Field label={ui("Must be completed first", "ต้องเรียนให้เสร็จก่อน")}><select className={fieldClass} required value={objectiveGraphPrerequisiteIdValue} onChange={(event) => setObjectiveGraphPrerequisiteId(event.target.value)} disabled={!objectiveGraphCandidates.length}><option value="">{ui("Choose prerequisite objective", "เลือกจุดประสงค์พื้นฐาน")}</option>{objectiveGraphCandidates.map((item) => <option key={item.id} value={item.id}>{objectiveGraphLabel(item.id)}</option>)}</select></Field>
                    <button type="submit" className={buttonClass} disabled={!objectiveGraphObjectiveIdValue || !objectiveGraphPrerequisiteIdValue || objectiveGraphQuery.isError || alignmentKnowledgeQuery.isError || saveMutation.isPending}>{saveMutation.isPending ? ui("Saving…", "กำลังบันทึก…") : ui("Add prerequisite", "เพิ่มเงื่อนไขพื้นฐาน")}</button>
                    <p className="text-xs text-slate-500">{ui("Prerequisites must belong to the same subject. Example: “Fractions” can be a prerequisite for “Adding fractions”. An objective cannot depend on itself or form a circular chain.", "จุดประสงค์พื้นฐานที่จำเป็นต้องอยู่ในรายวิชาเดียวกัน เช่น “เศษส่วน” อาจเป็นพื้นฐานของ “การบวกเศษส่วน” จุดประสงค์หนึ่งไม่สามารถกำหนดให้เป็นพื้นฐานของตนเองหรือสร้างความสัมพันธ์วนซ้ำได้")}</p>
                    {!alignmentObjectives.length && !alignmentKnowledgeQuery.isPending && <p className="text-xs text-amber-700">{ui("Create learning objectives before defining prerequisites.", "โปรดสร้างจุดประสงค์การเรียนรู้ก่อนกำหนดความรู้พื้นฐานที่จำเป็น")}</p>}
                  </form>
                  <div className="space-y-3 rounded-xl border border-slate-200 p-4">
                    <div><h3 className="font-semibold text-slate-900">{ui("Existing prerequisites", "เงื่อนไขพื้นฐานที่มีอยู่")}</h3><p className="mt-1 text-xs text-slate-500">{ui("Select an objective to view what students should learn first.", "เลือกจุดประสงค์การเรียนรู้เพื่อดูสิ่งที่นักเรียนควรเรียนรู้ก่อน")}</p></div>
                    {objectiveGraphQuery.isError && <p role="alert" className="text-sm text-red-700">{ui("Prerequisite links could not be loaded.", "ไม่สามารถโหลดความสัมพันธ์ของความรู้พื้นฐานได้")}  <button type="button" className="font-semibold underline" onClick={() => void objectiveGraphQuery.refetch()}>{ui("Try again", "ลองอีกครั้ง")}</button></p>}
                    {objectiveGraphQuery.isPending || alignmentKnowledgeQuery.isPending ? <p className="text-sm text-slate-500">{ui("Loading objective graph…", "กำลังโหลดแผนผังจุดประสงค์การเรียนรู้…")}</p> : objectiveGraphCurrentPrerequisites.map((item) => <div key={item.objectiveId + item.prerequisiteObjectiveId} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2"><span className="min-w-0 text-sm text-slate-800">{objectiveGraphLabel(item.prerequisiteObjectiveId)}</span><button type="button" className="shrink-0 text-xs font-semibold text-red-700 underline disabled:opacity-50" disabled={saveMutation.isPending} onClick={() => void removeObjectivePrerequisite(item.prerequisiteObjectiveId)}>{ui("Remove", "นำออก")}</button></div>)}
                    {!objectiveGraphQuery.isPending && !alignmentKnowledgeQuery.isPending && !objectiveGraphQuery.isError && !objectiveGraphCurrentPrerequisites.length && <p className="text-sm text-slate-500">{ui("No prerequisites have been defined for this objective.", "ยังไม่ได้กำหนดความรู้พื้นฐานสำหรับจุดประสงค์นี้")}</p>}
                  </div>
                </div>
              </Section>

              <Section title={t("schoolSetup.academicYearsSection")} description={t("schoolSetup.academicYearsDescription")}>
                <form className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" onSubmit={submitYear}>
                  <Field label={t("schoolSetup.yearName")}><input className={fieldClass} required maxLength={100} value={yearForm.name} onChange={(event) => setYearForm((form) => ({ ...form, name: event.target.value }))} placeholder={t("schoolSetup.yearNamePlaceholder")} /></Field>
                  <Field label={t("schoolSetup.yearCode")}><input className={fieldClass} required maxLength={40} value={yearForm.code} onChange={(event) => setYearForm((form) => ({ ...form, code: event.target.value }))} placeholder="AY-2026" /></Field>
                  <Field label={t("schoolAdmin.status")}><select className={fieldClass} value={yearForm.status} onChange={(event) => setYearForm((form) => ({ ...form, status: event.target.value as AcademicPeriodStatus }))}><option value="planned">{t("schoolSetup.planned")}</option><option value="active">{t("schoolAdmin.active")}</option><option value="closed">{t("schoolSetup.closed")}</option></select></Field>
                  <Field label={t("schoolSetup.startsOn")}><SchoolDateInput className={fieldClass} language={language} required value={yearForm.startsOn} onChange={(value) => setYearForm((form) => ({ ...form, startsOn: value }))} /></Field>
                  <Field label={t("schoolSetup.endsOn")}><SchoolDateInput className={fieldClass} language={language} required value={yearForm.endsOn} onChange={(value) => setYearForm((form) => ({ ...form, endsOn: value }))} /></Field>
                  <div className="flex items-end gap-2 md:col-span-2"><button className={buttonClass} type="submit" disabled={saveMutation.isPending}>{saveMutation.isPending ? t("schoolAdmin.saving") : editingYearId ? t("schoolSetup.saveAcademicYear") : t("schoolSetup.createAcademicYear")}</button>{editingYearId && <button className={secondaryButtonClass} type="button" onClick={() => { setEditingYearId(""); setYearForm(emptyYearForm); }}>{t("schoolSetup.cancelEdit")}</button>}</div>
                </form>
                <div className="mt-5 overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-3 py-3">{t("schoolSetup.year")}</th><th className="px-3 py-3">{t("schoolSetup.dates")}</th><th className="px-3 py-3">{t("schoolAdmin.status")}</th><th className="px-3 py-3">{t("schoolAdmin.actions")}</th></tr></thead><tbody className="divide-y divide-slate-100">{academicYears.map((year) => <tr key={year.id} className={year.id === academicYearId ? "bg-slate-50" : ""}><td className="px-3 py-3"><p className="font-semibold text-slate-900">{academicDisplayName(year.name)}</p><p className="text-xs text-slate-500">{year.code}</p></td><td className="px-3 py-3 text-slate-600">{formatSchoolDate(year.startsOn)} – {formatSchoolDate(year.endsOn)}</td><td className="px-3 py-3"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold capitalize text-slate-700">{translateAcademicStatus(year.status)}</span></td><td className="px-3 py-3"><div className="flex flex-wrap gap-2"><button type="button" className={secondaryButtonClass} onClick={() => { setSelectedAcademicYearId(year.id); setSelectedClassGroupId(""); setSelectedUserIds([]); setEditingTermId(""); setTermForm(emptyTermForm); setEditingClassId(""); setClassForm(emptyClassForm); setSubjectToAdd(""); setUserToAdd(""); }}>{t("schoolSetup.select")}</button><button type="button" className={secondaryButtonClass} onClick={() => editYear(year)}>{t("schoolSetup.edit")}</button></div></td></tr>)}</tbody></table>{!academicYears.length && <p className="py-4 text-sm text-slate-500">{t("schoolSetup.noAcademicYears")}</p>}</div>
              </Section>

              <Section title={t("schoolSetup.termsSection")} description={selectedYear ? t("schoolSetup.manageTermsWithin") + " " + academicDisplayName(selectedYear.name) + "." : t("schoolSetup.createYearBeforeTerms")}>
                {!selectedYear ? <p className="text-sm text-slate-500">{t("schoolSetup.selectYearToContinue")}</p> : <>
                  <form className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" onSubmit={submitTerm}>
                    <Field label={t("schoolSetup.termName")}><input className={fieldClass} required maxLength={100} value={termForm.name} onChange={(event) => setTermForm((form) => ({ ...form, name: event.target.value }))} placeholder={ui("Term 1", "ภาคเรียนที่ 1")} /></Field>
                    <Field label={t("schoolSetup.termCode")}><input className={fieldClass} required maxLength={40} value={termForm.code} onChange={(event) => setTermForm((form) => ({ ...form, code: event.target.value }))} placeholder="T1" /></Field>
                    <Field label={t("schoolSetup.sequence")}><input className={fieldClass} type="number" min={1} step={1} required value={termForm.sequenceNo} onChange={(event) => setTermForm((form) => ({ ...form, sequenceNo: event.target.value }))} /></Field>
                    <Field label={t("schoolAdmin.status")}><select className={fieldClass} value={termForm.status} onChange={(event) => setTermForm((form) => ({ ...form, status: event.target.value as AcademicPeriodStatus }))}><option value="planned">{t("schoolSetup.planned")}</option><option value="active">{t("schoolAdmin.active")}</option><option value="closed">{t("schoolSetup.closed")}</option></select></Field>
                    <Field label={t("schoolSetup.startsOn")}><SchoolDateInput className={fieldClass} language={language} required value={termForm.startsOn} onChange={(value) => setTermForm((form) => ({ ...form, startsOn: value }))} /></Field>
                    <Field label={t("schoolSetup.endsOn")}><SchoolDateInput className={fieldClass} language={language} required value={termForm.endsOn} onChange={(value) => setTermForm((form) => ({ ...form, endsOn: value }))} /></Field>
                    <div className="flex items-end gap-2 md:col-span-2"><button className={buttonClass} type="submit" disabled={saveMutation.isPending}>{saveMutation.isPending ? t("schoolAdmin.saving") : editingTermId ? t("schoolSetup.saveTerm") : t("schoolSetup.createTerm")}</button>{editingTermId && <button className={secondaryButtonClass} type="button" onClick={() => { setEditingTermId(""); setTermForm(emptyTermForm); }}>{t("schoolSetup.cancelEdit")}</button>}</div>
                  </form>
                  {termsQuery.isPending ? <p className="mt-4 text-sm text-slate-500">{t("schoolSetup.loadingTerms")}</p> : <div className="mt-5 divide-y divide-slate-100 rounded-xl border border-slate-200">{terms.map((term) => <div key={term.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold text-slate-900">{term.sequenceNo}. {academicDisplayName(term.name)} <span className="text-xs font-normal text-slate-500">({term.code})</span></p><p className="mt-1 text-xs text-slate-500">{formatSchoolDate(term.startsOn)} – {formatSchoolDate(term.endsOn)} · {translateAcademicStatus(term.status)}</p></div><button type="button" className={secondaryButtonClass} onClick={() => editTerm(term)}>{t("schoolSetup.edit")}</button></div>)}{!termsQuery.isPending && !termsQuery.isError && !terms.length && <p className="p-4 text-sm text-slate-500">{t("schoolSetup.noTerms")}</p>}</div>}
                </>}
              </Section>

              <Section title={t("schoolSetup.classesSubjectsSection")} description={t("schoolSetup.classesSubjectsDescription")}>
                {!selectedYear ? <p className="text-sm text-slate-500">{t("schoolSetup.createOrSelectYearFirst")}</p> : <>
                  <form className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" onSubmit={submitClass}>
                    <Field label={t("schoolSetup.curriculum")}><select className={fieldClass} required value={classCurriculumId} onChange={(event) => setClassForm((form) => ({ ...form, curriculumId: event.target.value, gradeLevelId: "" }))}><option value="">{t("schoolSetup.chooseCurriculum")}</option>{curricula.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
                    <Field label={t("schoolSetup.gradeLevel")}><select className={fieldClass} required value={classGradeLevelId} onChange={(event) => setClassForm((form) => ({ ...form, gradeLevelId: event.target.value }))}><option value="">{t("schoolSetup.chooseGrade")}</option>{gradeLevels.map((item) => <option key={item.id} value={item.id}>{displaySchoolGradeName(item.name)} ({item.code})</option>)}</select></Field>
                    <Field label={t("schoolSetup.classCode")}><input className={fieldClass} required maxLength={40} value={classForm.code} onChange={(event) => setClassForm((form) => ({ ...form, code: event.target.value }))} placeholder="M1-MEP-A" /></Field>
                    <Field label={t("schoolSetup.className")}><input className={fieldClass} required maxLength={100} value={classForm.name} onChange={(event) => setClassForm((form) => ({ ...form, name: event.target.value }))} placeholder="M1 MEP English" /></Field>
                    <Field label={t("schoolAdmin.status")}><select className={fieldClass} value={classForm.status} onChange={(event) => setClassForm((form) => ({ ...form, status: event.target.value as ClassGroupStatus }))}><option value="planned">{t("schoolSetup.planned")}</option><option value="active">{t("schoolAdmin.active")}</option><option value="archived">{t("schoolSetup.archived")}</option></select></Field>
                    <div className="flex items-end gap-2 md:col-span-2"><button className={buttonClass} type="submit" disabled={saveMutation.isPending || !gradeLevels.length}>{saveMutation.isPending ? t("schoolAdmin.saving") : editingClassId ? t("schoolSetup.saveClass") : t("schoolSetup.createClass")}</button>{editingClassId && <button className={secondaryButtonClass} type="button" onClick={() => { setEditingClassId(""); setClassForm(emptyClassForm); }}>{t("schoolSetup.cancelEdit")}</button>}</div>
                  </form>
                  <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">{classGroups.map((group) => <div key={group.id} className={"flex flex-wrap items-center justify-between gap-3 p-4 " + (group.id === classGroupId ? "bg-slate-50" : "")}><div><p className="font-semibold text-slate-900">{group.name}</p><p className="mt-1 text-xs text-slate-500">{group.code} · {translateAcademicStatus(group.status)}</p></div><div className="flex gap-2"><button type="button" className={secondaryButtonClass} onClick={() => { setSelectedClassGroupId(group.id); setSelectedUserIds([]); setEditingClassId(""); setClassForm(emptyClassForm); setSubjectToAdd(""); setUserToAdd(""); }}>{t("schoolSetup.select")}</button><button type="button" className={secondaryButtonClass} onClick={() => editClass(group)}>{t("schoolSetup.edit")}</button></div></div>)}{!classGroups.length && <p className="p-4 text-sm text-slate-500">{t("schoolSetup.noClasses")}</p>}</div>
                    <div className="rounded-xl border border-slate-200 p-4">
                      <h3 className="font-semibold text-slate-900">{classGroups.find((group) => group.id === classGroupId)?.name ?? t("schoolSetup.selectClass")} · {ui("Subjects", "รายวิชา")}</h3>
                      {classGroupId ? <>
                        <div className="mt-3 flex flex-wrap gap-2"><select aria-label={t("schoolSetup.subjectToAdd")} className={fieldClass + " min-w-0 flex-1"} value={subjectToAdd} onChange={(event) => setSubjectToAdd(event.target.value)} disabled={curriculumSubjectsQuery.isPending || curriculumSubjectsQuery.isError}><option value="">{curriculumSubjectsQuery.isPending ? ui("Loading curriculum subjects…", "กำลังโหลดรายวิชาในหลักสูตร…") : t("schoolSetup.chooseSubject")}</option>{availableSubjects.map((subject) => <option key={subject.id} value={subject.id}>{displaySchoolSubjectName(subject.name)} ({subject.code})</option>)}</select><button type="button" className={buttonClass} disabled={!subjectToAdd || curriculumSubjectsQuery.isPending || curriculumSubjectsQuery.isError || saveMutation.isPending} onClick={async () => { const id = subjectToAdd; try { await saveMutation.mutateAsync(() => learningAcademicService.activateClassSubject(organizationId, classGroupId, id)); setSubjectToAdd(""); } catch { /* The mutation displays the failure above the forms. */ } }}>{t("schoolSetup.addSubject")}</button></div>
                        <div className="mt-4 space-y-2">{classSubjectsQuery.isPending ? <p className="text-sm text-slate-500">{t("schoolSetup.loadingSubjects")}</p> : classSubjects.map((item) => { const subject = subjects.find((candidate) => candidate.id === item.subjectId); return <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2"><div><p className="text-sm font-medium text-slate-800">{displaySchoolSubjectName(subject?.name ?? t("schoolSetup.unknownSubject"))}</p><p className="text-xs text-slate-500">{translateAcademicStatus(item.status)}</p></div><button type="button" className={secondaryButtonClass} disabled={saveMutation.isPending} onClick={() => saveMutation.mutate(() => learningAcademicService.updateClassSubjectStatus(item.id, item.status === "active" ? "archived" : "active"))}>{item.status === "active" ? t("schoolSetup.archive") : t("schoolSetup.reactivate")}</button></div>; })}{!classSubjectsQuery.isPending && !classSubjectsQuery.isError && !classSubjects.length && <p className="text-sm text-slate-500">{t("schoolSetup.noSubjectsAssigned")}</p>}</div>
                      </> : <p className="mt-3 text-sm text-slate-500">{t("schoolSetup.selectClassManageSubjects")}</p>}
                    </div>
                  </div>
                </>}
              </Section>

              <Section title={t("schoolSetup.rostersSection")} description={t("schoolSetup.rostersDescription")}>
                {!classGroupId ? <p className="text-sm text-slate-500">{t("schoolSetup.createOrSelectClassFirst")}</p> : <>
                  <div className="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]">
                    <Field label={t("schoolSetup.schoolUser")}><select className={fieldClass} value={userToAdd} onChange={(event) => setUserToAdd(event.target.value)}><option value="">{t("schoolSetup.chooseExistingAccount")}</option>{addableUsers.map((item) => <option key={item.id} value={item.id}>{item.name}{item.email ? " · " + item.email : ""}</option>)}</select></Field>
                    <Field label={t("schoolSetup.classRole")}><select className={fieldClass} value={membershipType} onChange={(event) => { setMembershipType(event.target.value as "student" | "teacher"); setUserToAdd(""); setSelectedUserIds([]); }}><option value="student">{t("schoolAdmin.student")}</option><option value="teacher">{t("schoolAdmin.teacher")}</option></select></Field>
                    <div className="flex items-end"><button type="button" className={buttonClass} disabled={!userToAdd || saveMutation.isPending} onClick={async () => { const selectedUserId = userToAdd; try { await saveMutation.mutateAsync(() => learningEnrollmentService.addMember({ tenantId: user.tenantId, organizationId, classGroupId, userId: selectedUserId, membershipType, status: "active" })); setUserToAdd(""); } catch { /* The mutation displays the failure above the forms. */ } }}>{t("schoolSetup.addToClass")}</button></div>
                  </div>
                  <div className="mt-4 rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div><h3 className="font-semibold text-slate-900">{t("schoolSetup.bulkAssignAccounts")}</h3><p className="mt-1 text-xs text-slate-500">{t("schoolSetup.bulkAssignPrefix")} {membershipType === "student" ? t("schoolAdmin.student") : t("schoolAdmin.teacher")}{t("schoolSetup.bulkAssignSuffix")}</p></div>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" className={secondaryButtonClass} disabled={!addableUsers.length} onClick={() => setSelectedUserIds(selectedUserIds.length === addableUsers.length ? [] : addableUsers.map((item) => item.id))}>{selectedUserIds.length === addableUsers.length && addableUsers.length ? t("schoolSetup.clearSelection") : t("schoolSetup.selectAllAvailable")}</button>
                        <button type="button" className={buttonClass} disabled={!selectedUserIds.length || saveMutation.isPending} onClick={() => void bulkAddMembers()}>{saveMutation.isPending ? t("schoolSetup.adding") : t("schoolSetup.addSelected") + ` (${selectedUserIds.length})`}</button>
                      </div>
                    </div>
                    {eligibleUsersQuery.isPending ? <p className="mt-3 text-sm text-slate-500">{t("schoolSetup.loadingEligibleAccounts")}</p> : addableUsers.length ? (
                      <div className="mt-3 grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2">
                        {addableUsers.map((item) => <label key={item.id} className="flex items-start gap-3 rounded-lg bg-slate-50 p-3 text-sm">
                          <input type="checkbox" className="mt-1" checked={selectedUserIds.includes(item.id)} onChange={(event) => setSelectedUserIds((current) => event.target.checked ? [...new Set([...current, item.id])] : current.filter((id) => id !== item.id))} />
                          <span className="min-w-0"><span className="block font-medium text-slate-800">{item.name}</span>{item.email && <span className="block break-all text-xs text-slate-500">{item.email}</span>}</span>
                        </label>)}
                      </div>
                    ) : <p className="mt-3 text-sm text-slate-500">{t("schoolSetup.noAdditionalAccounts")}</p>}
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-slate-500">{t("schoolSetup.exportIncludesInactive")}</p>
                    <button type="button" className={secondaryButtonClass} disabled={rosterQuery.isPending || rosterQuery.isError || !roster.length} onClick={exportRoster}>{t("schoolSetup.exportRoster")}</button>
                    <button type="button" className={secondaryButtonClass} disabled={!classGroups.length || eligibleUsersQuery.isPending} onClick={() => void exportSchoolRosters()}>{t("schoolSetup.exportSchoolRosters")}</button>
                  </div>
                  <div className="mt-5 overflow-x-auto">
                    {rosterQuery.isPending ? <p className="py-4 text-sm text-slate-500">{t("schoolSetup.loadingRoster")}</p> : roster.length ? (
                      <table className="min-w-full text-left text-sm">
                        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-3 py-3">{t("schoolSetup.account")}</th><th className="px-3 py-3">{t("schoolSetup.classRole")}</th><th className="px-3 py-3">{t("schoolAdmin.status")}</th><th className="px-3 py-3">{t("schoolSetup.action")}</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                          {roster.map((member) => {
                            const account = userById.get(member.userId);
                            return <tr key={member.id}>
                              <td className="px-3 py-3"><p className="font-semibold text-slate-900">{account?.name ?? t("schoolSetup.accountDetailsUnavailable")}</p><p className="text-xs text-slate-500">{account?.email || (rosterUsersQuery.isPending ? t("schoolSetup.loadingAccountDetails") : t("schoolSetup.verifyAccount"))}</p></td>
                              <td className="px-3 py-3 capitalize">{member.membershipType === "student" ? t("schoolAdmin.student") : t("schoolAdmin.teacher")}</td>
                              <td className="px-3 py-3 capitalize">{member.status === "active" ? t("schoolAdmin.active") : member.status === "inactive" ? t("schoolAdmin.inactive") : member.status}</td>
                              <td className="px-3 py-3">{member.status === "active"
                                ? <button type="button" className={secondaryButtonClass} disabled={saveMutation.isPending} onClick={() => saveMutation.mutate(() => learningEnrollmentService.removeMember(member.id))}>{t("schoolAdmin.deactivate")}</button>
                                : <button type="button" className={secondaryButtonClass} disabled={saveMutation.isPending} onClick={() => saveMutation.mutate(() => learningEnrollmentService.updateMember(member.id, { status: "active", joinedAt: new Date().toISOString() }))}>{t("schoolSetup.reactivate")}</button>}</td>
                            </tr>;
                          })}
                        </tbody>
                      </table>
                    ) : <p className="py-4 text-sm text-slate-500">{t("schoolSetup.noClassMembers")}</p>}
                  </div>
                  <p className="mt-3 text-xs leading-5 text-slate-500">{t("schoolSetup.membershipWorkflowNote")}</p>
                </>}
              </Section>

              <Section title={t("schoolSetup.attendanceRegisterSection")} description={t("schoolSetup.attendanceRegisterDescription")}>
                {!classGroupId ? <p className="text-sm text-slate-500">{t("schoolSetup.selectClassFirst")}</p> : <>
                  <div className="flex flex-wrap items-end gap-3">
                    <Field label={t("schoolSetup.attendanceDate")}><SchoolDateInput className={fieldClass} language={language} required value={attendanceDate} onChange={setAttendanceDate} /></Field>
                    <button type="button" className={secondaryButtonClass} disabled={!activeStudents.length || saveMutation.isPending} onClick={() => setAttendanceDraft((current) => ({ contextKey: attendanceContextKey, statuses: { ...(current.contextKey === attendanceContextKey ? current.statuses : {}), ...Object.fromEntries(activeStudents.map((student) => [student.userId, "present" as const])) }, notes: current.contextKey === attendanceContextKey ? current.notes : {} }))}>{t("schoolSetup.markAllPresent")}</button>
                    <button type="button" className={secondaryButtonClass} disabled={!activeStudents.length || attendanceQuery.isPending} onClick={exportAttendance}>{t("schoolAdmin.exportCsv")}</button>
                    <button type="button" className={buttonClass} disabled={!activeStudents.length || attendanceQuery.isPending || saveMutation.isPending} onClick={() => {
                      const records = activeStudents.map((student) => ({ studentUserId: student.userId, status: getAttendanceStatus(student.userId), note: getAttendanceNote(student.userId) }));
                      void saveMutation.mutateAsync(() => learningAttendanceService.saveRegister({ tenantId: user.tenantId, organizationId, classGroupId, attendanceDate, takenBy: user.id, records }));
                    }}>{saveMutation.isPending ? t("schoolSetup.savingAttendance") : t("schoolSetup.saveRegister")}</button>
                    {savedAttendance?.sessionId && savedAttendance.sessionStatus !== "submitted" ? (
                      <button type="button" className={buttonClass} disabled={!activeStudents.length || attendanceQuery.isPending || saveMutation.isPending || submitAttendanceMutation.isPending || attendanceSummary.unmarked > 0} onClick={() => {
                        const records = activeStudents.map((student) => ({ studentUserId: student.userId, status: getAttendanceStatus(student.userId), note: getAttendanceNote(student.userId) }));
                        void (async () => {
                          try {
                            await saveMutation.mutateAsync(() => learningAttendanceService.saveRegister({ tenantId: user.tenantId, organizationId, classGroupId, attendanceDate, takenBy: user.id, records }));
                            await submitAttendanceMutation.mutateAsync(savedAttendance.sessionId!);
                          } catch { /* Mutations expose the actionable error above the form. */ }
                        })();
                      }}>{submitAttendanceMutation.isPending ? t("schoolSetup.submitting") : t("schoolSetup.submitRegister")}</button>
                    ) : null}
                  </div>
                  {attendanceQuery.isPending ? <p className="mt-4 text-sm text-slate-500">{t("schoolSetup.loadingAttendance")}</p> : attendanceQuery.isError ? <p className="mt-4 text-sm text-red-700">{t("schoolSetup.registerLoadError")} {errorText(attendanceQuery.error)}</p> : activeStudents.length ? (
                    <>
                      <p className="mt-3 text-xs text-slate-500">{language === "th" ? `ทำเครื่องหมายแล้ว ${activeStudents.filter((student) => getAttendanceStatus(student.userId) !== "unmarked").length} จาก ${activeStudents.length} คน สำหรับวันที่ ${formatSchoolDate(attendanceDate)}` : `${activeStudents.filter((student) => getAttendanceStatus(student.userId) !== "unmarked").length} of ${activeStudents.length} ${t("schoolSetup.studentsMarkedFor")} ${attendanceDate}.`}</p>
                      {savedAttendance?.sessionStatus === "submitted" ? <p className="mt-2 text-xs font-semibold text-emerald-700">{t("schoolSetup.registerSubmitted")}</p> : savedAttendance?.sessionId ? <p className="mt-2 text-xs text-slate-500">{t("schoolSetup.registerSavedOpen")}</p> : null}
                      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                        {([
                          { label: t("schoolAdmin.present"), value: attendanceSummary.present },
                          { label: t("schoolAdmin.absent"), value: attendanceSummary.absent },
                          { label: t("schoolAdmin.late"), value: attendanceSummary.late },
                          { label: t("schoolAdmin.excused"), value: attendanceSummary.excused },
                          { label: t("schoolSetup.unmarked"), value: attendanceSummary.unmarked },
                        ] as const).map((item) => <div key={item.label} className="rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="text-xs font-medium text-slate-500">{item.label}</p><p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{item.value}</p></div>)}
                      </div>
                      <div className="mt-4 overflow-x-auto">
                        <table className="min-w-full text-left text-sm">
                          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-3 py-3">{t("schoolAdmin.student")}</th><th className="px-3 py-3">{t("schoolSetup.attendance")}</th><th className="px-3 py-3">{t("schoolSetup.noteOptional")}</th></tr></thead>
                          <tbody className="divide-y divide-slate-100">
                            {activeStudents.map((student) => {
                              const account = userById.get(student.userId);
                              return <tr key={student.userId}>
                                <td className="px-3 py-3"><p className="font-medium text-slate-900">{account?.name ?? t("schoolAdmin.studentAccountFallback")}</p><p className="text-xs text-slate-500">{account?.email ?? student.userId}</p></td>
                                <td className="px-3 py-3"><select aria-label={`Attendance for ${account?.name ?? "student"}`} className={fieldClass + " min-w-36"} value={getAttendanceStatus(student.userId)} onChange={(event) => updateAttendanceDraft(student.userId, { status: event.target.value as LearningAttendanceStatus })}><option value="unmarked">{t("schoolSetup.notMarked")}</option><option value="present">{ui("Present", "มาเรียน")}</option><option value="absent">{ui("Absent", "ขาดเรียน")}</option><option value="late">{ui("Late", "มาสาย")}</option><option value="excused">{ui("Excused", "ลา")}</option></select></td>
                                <td className="px-3 py-3"><input aria-label={`Attendance note for ${account?.name ?? "student"}`} className={fieldClass + " min-w-48"} maxLength={300} value={getAttendanceNote(student.userId)} onChange={(event) => updateAttendanceDraft(student.userId, { note: event.target.value })} placeholder={t("schoolSetup.optionalNote")} /></td>
                              </tr>;
                            })}
                          </tbody>
                        </table>
                      </div>
                      <p className="mt-3 text-xs leading-5 text-slate-500">{t("schoolSetup.attendanceRegisterNote")}</p>
                    </>
                  ) : <p className="mt-4 text-sm text-slate-500">{t("schoolSetup.noActiveStudentsClass")}</p>}
                </>}
              </Section>
            <Section title={t("schoolSetup.attendanceHistory")} description={t("schoolSetup.attendanceHistoryDescription")}>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label={t("schoolSetup.fromDate")}><SchoolDateInput className={fieldClass} language={language} value={historyStartDate} max={historyEndDate || undefined} onChange={setHistoryStartDate} /></Field>
                  <Field label={t("schoolSetup.toDate")}><SchoolDateInput className={fieldClass} language={language} value={historyEndDate} min={historyStartDate || undefined} onChange={setHistoryEndDate} /></Field>
                  <div className="flex items-end"><button type="button" className={secondaryButtonClass} disabled={!attendanceHistoryQuery.data?.length} onClick={() => exportAttendanceHistory(attendanceHistoryQuery.data ?? [])}>{t("schoolSetup.exportHistoryCsv")}</button></div>
                </div>
                {historyStartDate > historyEndDate ? <p role="alert" className="mt-4 text-sm text-red-700">{t("schoolSetup.dateRangeInvalid")}</p> : attendanceHistoryQuery.isPending ? <p className="mt-4 text-sm text-slate-500">{t("schoolSetup.loadingAttendanceHistory")}</p> : attendanceHistoryQuery.isError ? <p role="alert" className="mt-4 text-sm text-red-700">{t("schoolSetup.attendanceHistoryLoadError")} {errorText(attendanceHistoryQuery.error)}</p> : !(attendanceHistoryQuery.data ?? []).length ? <p className="mt-4 text-sm text-slate-500">{t("schoolSetup.noSavedAttendanceHistory")}</p> : <div className="mt-4 overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-3 py-3">{t("schoolAdmin.date")}</th><th className="px-3 py-3">{ui("Present", "มาเรียน")}</th><th className="px-3 py-3">{ui("Absent", "ขาดเรียน")}</th><th className="px-3 py-3">{ui("Late", "มาสาย")}</th><th className="px-3 py-3">{ui("Excused", "ลา")}</th><th className="px-3 py-3">{t("schoolAdmin.marked")}</th></tr></thead><tbody className="divide-y divide-slate-100">{(attendanceHistoryQuery.data ?? []).map((row) => <tr key={row.date}><td className="px-3 py-3 font-medium text-slate-900">{formatSchoolDate(row.date)}</td><td className="px-3 py-3 tabular-nums">{row.present}</td><td className="px-3 py-3 tabular-nums">{row.absent}</td><td className="px-3 py-3 tabular-nums">{row.late}</td><td className="px-3 py-3 tabular-nums">{row.excused}</td><td className="px-3 py-3 tabular-nums">{row.marked}</td></tr>)}</tbody></table><p className="mt-3 text-xs text-slate-500">{t("schoolSetup.attendanceHistoryNote")}</p></div>}
              </Section>
              <Section title={t("schoolSetup.schoolAttendanceReport")} description={t("schoolSetup.schoolAttendanceReportDescription")}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-slate-500">{t("schoolSetup.showingSchoolAttendanceLimit")}</p>
                  <button type="button" className={secondaryButtonClass} disabled={!organizationAttendanceHistoryQuery.data?.length} onClick={() => exportOrganizationAttendanceHistory(organizationAttendanceHistoryQuery.data ?? [])}>{t("schoolSetup.exportSchoolAttendanceCsv")}</button>
                </div>
                {historyStartDate > historyEndDate ? <p role="alert" className="mt-4 text-sm text-red-700">{t("schoolSetup.dateRangeInvalid")}</p> : organizationAttendanceHistoryQuery.isPending ? <p className="mt-4 text-sm text-slate-500">{t("schoolSetup.loadingSchoolAttendance")}</p> : organizationAttendanceHistoryQuery.isError ? <p role="alert" className="mt-4 text-sm text-red-700">{t("schoolSetup.schoolAttendanceLoadError")} {errorText(organizationAttendanceHistoryQuery.error)}</p> : !(organizationAttendanceHistoryQuery.data ?? []).length ? <p className="mt-4 text-sm text-slate-500">{t("schoolSetup.noSavedAttendanceHistory")}</p> : <div className="mt-4 overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-3 py-3">{t("schoolAdmin.class")}</th><th className="px-3 py-3">{t("schoolAdmin.date")}</th><th className="px-3 py-3">{ui("Present", "มาเรียน")}</th><th className="px-3 py-3">{ui("Absent", "ขาดเรียน")}</th><th className="px-3 py-3">{ui("Late", "มาสาย")}</th><th className="px-3 py-3">{ui("Excused", "ลา")}</th><th className="px-3 py-3">{t("schoolAdmin.marked")}</th></tr></thead><tbody className="divide-y divide-slate-100">{(organizationAttendanceHistoryQuery.data ?? []).map((row) => <tr key={row.classGroupId + ":" + row.attendanceDate}><td className="px-3 py-3 font-medium text-slate-900">{row.className || row.classCode || "Class"}</td><td className="px-3 py-3">{formatSchoolDate(row.attendanceDate)}</td><td className="px-3 py-3 tabular-nums">{row.presentCount}</td><td className="px-3 py-3 tabular-nums">{row.absentCount}</td><td className="px-3 py-3 tabular-nums">{row.lateCount}</td><td className="px-3 py-3 tabular-nums">{row.excusedCount}</td><td className="px-3 py-3 tabular-nums">{row.markedCount}</td></tr>)}</tbody></table><p className="mt-3 text-xs text-slate-500">{t("schoolSetup.schoolAttendanceNote")}</p></div>}
              </Section>
              </>
          )}
        </>
      )}
    </div>
  );
}
