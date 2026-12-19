import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, BookOpen, Save } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { useTranslation } from "@/core/i18n/useTranslation";
import { learningContentService } from "@/features/learning-content";
import { learningTeacherService } from "@/features/learning-teacher";

const inputClass = "mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200";
const labelClass = "block text-sm font-medium text-slate-700";

function slugify(value: string) {
  return value.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div className="mb-4"><h2 className="text-lg font-semibold text-slate-950">{title}</h2><p className="mt-1 text-sm leading-6 text-slate-500">{description}</p></div>{children}</section>;
}

function Field({ label, children, required = false }: { label: string; children: React.ReactNode; required?: boolean }) {
  return <label className={labelClass}>{label}{required ? " *" : ""}{children}</label>;
}

export default function TeacherLessonPlanningPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [classGroupId, setClassGroupId] = useState("");
  const [curriculumId, setCurriculumId] = useState("");
  const [gradeLevelId, setGradeLevelId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [skillId, setSkillId] = useState("");
  const [topicId, setTopicId] = useState("");
  const [objectiveId, setObjectiveId] = useState("");
  const [title, setTitle] = useState("");
  const [code, setCode] = useState("");
  const [languageCode, setLanguageCode] = useState("en");
  const [durationMinutes, setDurationMinutes] = useState("50");
  const [priorKnowledge, setPriorKnowledge] = useState("");
  const [resources, setResources] = useState("");
  const [openingActivity, setOpeningActivity] = useState("");
  const [instruction, setInstruction] = useState("");
  const [guidedPractice, setGuidedPractice] = useState("");
  const [independentPractice, setIndependentPractice] = useState("");
  const [assessment, setAssessment] = useState("");
  const [differentiation, setDifferentiation] = useState("");
  const [extension, setExtension] = useState("");
  const [formError, setFormError] = useState("");

  const classesQuery = useQuery({
    queryKey: ["learning", "teacher-classes", user?.id],
    queryFn: () => learningTeacherService.listTeacherClasses(user!.id),
    enabled: Boolean(user?.id),
  });
  const classes = classesQuery.data ?? [];
  const validClassGroupId = classes.some((item) => item.classGroup.id === classGroupId) ? classGroupId : "";
  const selectedClass = classes.find((item) => item.classGroup.id === validClassGroupId);
  const organizationId = selectedClass?.membership.organizationId ?? "";

  const curriculaQuery = useQuery({
    queryKey: ["learning", "lesson-planning", "curricula"],
    queryFn: () => learningContentService.listCurricula(),
    enabled: Boolean(user?.id),
  });
  const curricula = curriculaQuery.data ?? [];
  const validCurriculumId = curricula.some((item) => item.id === curriculumId) ? curriculumId : "";
  const gradeLevelsQuery = useQuery({
    queryKey: ["learning", "lesson-planning", "grade-levels", validCurriculumId],
    queryFn: () => learningContentService.listGradeLevels(validCurriculumId),
    enabled: Boolean(validCurriculumId),
  });
  const gradeLevels = gradeLevelsQuery.data ?? [];
  const validGradeLevelId = gradeLevels.some((item) => item.id === gradeLevelId) ? gradeLevelId : "";
  const subjectsQuery = useQuery({
    queryKey: ["learning", "lesson-planning", "subjects", validCurriculumId],
    queryFn: () => learningContentService.listSubjects(validCurriculumId),
    enabled: Boolean(validCurriculumId),
  });
  const subjects = subjectsQuery.data ?? [];
  const validSubjectId = subjects.some((item) => item.id === subjectId) ? subjectId : "";
  const skillsQuery = useQuery({
    queryKey: ["learning", "lesson-planning", "skills", validSubjectId],
    queryFn: () => learningContentService.listSkills(validSubjectId),
    enabled: Boolean(validSubjectId),
  });
  const skills = skillsQuery.data ?? [];
  const validSkillId = skills.some((item) => item.id === skillId) ? skillId : "";
  const topicsQuery = useQuery({
    queryKey: ["learning", "lesson-planning", "topics", validSkillId],
    queryFn: () => learningContentService.listTopics(validSkillId),
    enabled: Boolean(validSkillId),
  });
  const topics = topicsQuery.data ?? [];
  const validTopicId = topics.some((item) => item.id === topicId) ? topicId : "";
  const alignmentsQuery = useQuery({
    queryKey: ["learning", "lesson-planning", "alignments", validCurriculumId, validGradeLevelId],
    queryFn: () => learningContentService.listAlignments(undefined, validCurriculumId, validGradeLevelId),
    enabled: Boolean(validCurriculumId && validGradeLevelId),
  });
  const alignedObjectiveIds = useMemo(() => new Set((alignmentsQuery.data ?? []).map((item) => item.objectiveId)), [alignmentsQuery.data]);
  const objectivesQuery = useQuery({
    queryKey: ["learning", "lesson-planning", "objectives", validTopicId],
    queryFn: () => learningContentService.listObjectives(validTopicId),
    enabled: Boolean(validTopicId),
  });
  const objectives = (objectivesQuery.data ?? []).filter((item) => alignedObjectiveIds.has(item.id));
  const selectedObjective = objectives.find((item) => item.id === objectiveId);
  const alignmentQueriesFailed = curriculaQuery.isError || gradeLevelsQuery.isError || subjectsQuery.isError || skillsQuery.isError || topicsQuery.isError || alignmentsQuery.isError || objectivesQuery.isError;\n  const alignmentQueriesPending = curriculaQuery.isPending || (Boolean(validCurriculumId) && (gradeLevelsQuery.isPending || subjectsQuery.isPending)) || (Boolean(validSubjectId) && skillsQuery.isPending) || (Boolean(validSkillId) && topicsQuery.isPending) || (Boolean(validCurriculumId && validGradeLevelId) && alignmentsQuery.isPending) || (Boolean(validTopicId) && objectivesQuery.isPending);\n  const existingContentQuery = useQuery({
    queryKey: ["learning", "lesson-planning", "existing-content", organizationId],
    queryFn: () => learningContentService.listContent(organizationId),
    enabled: Boolean(organizationId),
  });

  const createPlan = useMutation({
    mutationFn: async () => {
      if (!user?.id || !organizationId || !selectedClass) throw new Error(t("teacherLessonPlan.selectActiveClass"));
      if (alignmentQueriesFailed || alignmentQueriesPending) throw new Error("Curriculum data is still loading or could not be retrieved. Refresh the page and try again.");\n      if (existingContentQuery.isError || existingContentQuery.isPending) throw new Error("The content library could not be checked for duplicate lesson codes.");\n      if (!validCurriculumId || !validGradeLevelId || !validSubjectId || !validSkillId || !validTopicId || !selectedObjective) {
        throw new Error(t("teacherLessonPlan.selectAlignment"));
      }
      if (!title.trim() || !code.trim()) throw new Error(t("teacherLessonPlan.requiredFields"));
      if (!openingActivity.trim() || !instruction.trim() || !guidedPractice.trim() || !assessment.trim()) {
        throw new Error(t("teacherLessonPlan.completeSections"));
      }
      const duration = Number(durationMinutes);
      if (!Number.isInteger(duration) || duration < 5 || duration > 300) throw new Error(t("teacherLessonPlan.durationRange"));
      const normalizedCode = code.trim().toUpperCase();
      if ((existingContentQuery.data ?? []).some((item) => item.code.trim().toUpperCase() === normalizedCode)) {
        throw new Error(t("teacherLessonPlan.duplicateCode"));
      }

      const sections = [
        { type: "text", title: "Lesson overview", body: ["Class context: " + selectedClass.classGroup.name + " (" + selectedClass.classGroup.code + ")", "Curriculum: " + (curricula.find((item) => item.id === validCurriculumId)?.name ?? ""), "Grade level: " + (gradeLevels.find((item) => item.id === validGradeLevelId)?.name ?? ""), "Subject: " + (subjects.find((item) => item.id === validSubjectId)?.name ?? ""), "Duration: " + duration + " minutes", "Language: " + languageCode.toUpperCase(), priorKnowledge.trim() ? "Prior knowledge: " + priorKnowledge.trim() : ""].filter(Boolean).join("\n") },
        { type: "text", title: "Learning objective", body: selectedObjective.code + " — " + selectedObjective.name + (selectedObjective.description ? "\n" + selectedObjective.description : "") },
        { type: "text", title: "Resources and preparation", body: resources.trim() || "No additional resources specified." },
        { type: "text", title: "Opening activity", body: openingActivity.trim() },
        { type: "text", title: "Teaching and modelling", body: instruction.trim() },
        { type: "text", title: "Guided practice", body: guidedPractice.trim() },
        { type: "text", title: "Independent practice", body: independentPractice.trim() || "Not specified." },
        { type: "text", title: "Assessment and exit ticket", body: assessment.trim() },
        { type: "text", title: "Differentiation and support", body: differentiation.trim() || "Not specified." },
        { type: "text", title: "Extension or homework", body: extension.trim() || "Not specified." },
      ];
      let contentId: string | null = null;
      try {
        const item = await learningContentService.createContent({
          organizationId,
          code: normalizedCode,
          title: title.trim(),
          contentType: "lesson",
          languageCode,
          createdBy: user.id,
        });
        contentId = item.id;
        await learningContentService.createVersion({
          contentItemId: item.id,
          versionNo: 1,
          body: { sections },
          changeSummary: "Initial structured lesson plan",
          createdBy: user.id,
        });
        await learningContentService.addObjective({ contentItemId: item.id, objectiveId: selectedObjective.id, sequenceNo: 1 });
        return item;
      } catch (error) {
        if (contentId) {
          try { await learningContentService.deleteContent(contentId); } catch { /* Keep the original save error. */ }
        }
        throw error;
      }
    },
    onSuccess: async (item) => {
      await queryClient.invalidateQueries({ queryKey: ["learning", "teacher-content-library"] });
      await queryClient.invalidateQueries({ queryKey: ["learning", "content"] });
      navigate("/teacher/content/" + item.id);
    },
    onError: (error: Error) => setFormError(error.message),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    if (createPlan.isPending) return;
    createPlan.mutate();
  }

  if (!user) return <div className="rounded-2xl border border-slate-200 bg-white p-6">{t("teacherLessonPlan.signIn")}</div>;
  if (classesQuery.isPending) return <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />;
  if (classesQuery.isError) return <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800">{t("teacherLessonPlan.loadError")}</div>;
  if (!classes.length) return <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-900"><h1 className="font-semibold">{t("teacherLessonPlan.noClass")}</h1><p className="mt-1 text-sm">{t("teacherLessonPlan.noClassHelp")}</p></div>;

  return <div className="mx-auto max-w-5xl space-y-6">
    <header className="rounded-2xl bg-slate-900 p-6 text-white sm:p-8">
      <Link to="/teacher" className="inline-flex items-center gap-2 text-sm text-slate-300 hover:text-white"><ArrowLeft size={16}/>{t("teacherLessonPlan.back")}</Link>
      <div className="mt-4 flex items-start gap-3"><div className="rounded-xl bg-white/10 p-3"><BookOpen size={22}/></div><div><p className="text-sm font-medium text-slate-300">{t("teacherLessonPlan.support")}</p><h1 className="mt-1 text-2xl font-bold sm:text-3xl">{t("teacherLessonPlan.title")}</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-300">{t("teacherLessonPlan.intro")}</p></div></div>
    </header>

    <form onSubmit={submit} className="space-y-5">
      <Section title={t("teacherLessonPlan.sectionTeachingContext")} description="Select the school class and align the plan to an existing curriculum outcome.">\n        {(curriculaQuery.isError || gradeLevelsQuery.isError || subjectsQuery.isError || skillsQuery.isError || topicsQuery.isError || alignmentsQuery.isError || objectivesQuery.isError) && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">Some curriculum options could not be loaded. Refresh the page; do not save until all curriculum selections are available.</div>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("teacherLessonPlan.fieldTeacherClass")} required><select value={validClassGroupId} onChange={(event) => setClassGroupId(event.target.value)} className={inputClass} required><option value="">{t("teacherLessonPlan.selectClass")}</option>{classes.map((item) => <option key={item.classGroup.id} value={item.classGroup.id}>{item.classGroup.name} ({item.classGroup.code})</option>)}</select></Field>
          <Field label={t("teacherLessonPlan.fieldCurriculum")} required><select value={validCurriculumId} onChange={(event) => { setCurriculumId(event.target.value); setGradeLevelId(""); setSubjectId(""); setSkillId(""); setTopicId(""); setObjectiveId(""); }} className={inputClass} required><option value="">{t("teacherLessonPlan.selectCurriculum")}</option>{curricula.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select></Field>
          <Field label={t("teacherLessonPlan.fieldGradeLevel")} required><select value={validGradeLevelId} onChange={(event) => { setGradeLevelId(event.target.value); setObjectiveId(""); }} className={inputClass} disabled={!validCurriculumId} required><option value="">{t("teacherLessonPlan.selectGrade")}</option>{gradeLevels.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select></Field>
          <Field label={t("teacherLessonPlan.fieldSubject")} required><select value={validSubjectId} onChange={(event) => { setSubjectId(event.target.value); setSkillId(""); setTopicId(""); setObjectiveId(""); }} className={inputClass} disabled={!validCurriculumId} required><option value="">{t("teacherLessonPlan.selectSubject")}</option>{subjects.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select></Field>
          <Field label={t("teacherLessonPlan.fieldSkill")} required><select value={validSkillId} onChange={(event) => { setSkillId(event.target.value); setTopicId(""); setObjectiveId(""); }} className={inputClass} disabled={!validSubjectId} required><option value="">{t("teacherLessonPlan.selectSkill")}</option>{skills.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select></Field>
          <Field label={t("teacherLessonPlan.fieldTopic")} required><select value={validTopicId} onChange={(event) => { setTopicId(event.target.value); setObjectiveId(""); }} className={inputClass} disabled={!validSkillId} required><option value="">{t("teacherLessonPlan.selectTopic")}</option>{topics.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select></Field>
          <Field label={t("teacherLessonPlan.fieldLearningObjective")} required><select value={selectedObjective?.id ?? ""} onChange={(event) => setObjectiveId(event.target.value)} className={inputClass} disabled={!validTopicId || alignmentsQuery.isPending} required><option value="">{t("teacherLessonPlan.selectObjective")}</option>{objectives.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select>{alignmentsQuery.isError && <span className="mt-1 block text-xs text-red-700">{t("teacherLessonPlan.alignmentError")}</span>}{validTopicId && !alignmentsQuery.isPending && !alignmentsQuery.isError && !objectives.length && <span className="mt-1 block text-xs text-amber-700">{t("teacherLessonPlan.noAlignedObjective")}</span>}</Field>
        </div>
      </Section>

      <Section title={t("teacherLessonPlan.sectionLessonDetails")} description="Identify the plan and choose the learner-facing language.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("teacherLessonPlan.fieldLessonTitle")} required><input value={title} onChange={(event) => { setTitle(event.target.value); if (!code) setCode(slugify(event.target.value)); }} className={inputClass} maxLength={160} required placeholder={t("teacherLessonPlan.titlePlaceholder")}/></Field>
          <Field label={t("teacherLessonPlan.fieldContentCode")} required><input value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} className={inputClass} maxLength={80} required placeholder={t("teacherLessonPlan.codePlaceholder")}/></Field>
          <Field label={t("teacherLessonPlan.fieldDuration")} required><input type="number" min={5} max={300} step={1} value={durationMinutes} onChange={(event) => setDurationMinutes(event.target.value)} className={inputClass} required/></Field>
          <Field label={t("teacherLessonPlan.fieldPlanLanguage")} required><select value={languageCode} onChange={(event) => setLanguageCode(event.target.value)} className={inputClass}><option value="en">{t("teacherLessonPlan.english")}</option><option value="th">{t("teacherLessonPlan.thai")}</option><option value="sw">{t("teacherLessonPlan.swahili")}</option></select></Field>
          <div className="sm:col-span-2"><Field label={t("teacherLessonPlan.fieldPriorKnowledge")}><textarea value={priorKnowledge} onChange={(event) => setPriorKnowledge(event.target.value)} className={inputClass} rows={2} placeholder={t("teacherLessonPlan.priorPlaceholder")}/></Field></div>
          <div className="sm:col-span-2"><Field label={t("teacherLessonPlan.fieldResources")}><textarea value={resources} onChange={(event) => setResources(event.target.value)} className={inputClass} rows={2} placeholder={t("teacherLessonPlan.resourcesPlaceholder")}/></Field></div>
        </div>
      </Section>

      <Section title={t("teacherLessonPlan.sectionTeachingSequence")} description="Plan the lesson in a clear progression from introduction to guided and independent work.">
        <div className="space-y-4">
          <Field label={t("teacherLessonPlan.fieldOpeningActivity")} required><textarea value={openingActivity} onChange={(event) => setOpeningActivity(event.target.value)} className={inputClass} rows={3} required placeholder={t("teacherLessonPlan.openingPlaceholder")}/></Field>
          <Field label={t("teacherLessonPlan.fieldTeacherExplanation")} required><textarea value={instruction} onChange={(event) => setInstruction(event.target.value)} className={inputClass} rows={4} required placeholder={t("teacherLessonPlan.instructionPlaceholder")}/></Field>
          <Field label={t("teacherLessonPlan.fieldGuidedPractice")} required><textarea value={guidedPractice} onChange={(event) => setGuidedPractice(event.target.value)} className={inputClass} rows={3} required placeholder={t("teacherLessonPlan.guidedPlaceholder")}/></Field>
          <Field label={t("teacherLessonPlan.fieldIndependentPractice")}><textarea value={independentPractice} onChange={(event) => setIndependentPractice(event.target.value)} className={inputClass} rows={3} placeholder={t("teacherLessonPlan.independentPlaceholder")}/></Field>
          <Field label={t("teacherLessonPlan.fieldAssessment")} required><textarea value={assessment} onChange={(event) => setAssessment(event.target.value)} className={inputClass} rows={3} required placeholder={t("teacherLessonPlan.assessmentPlaceholder")}/></Field>
          <Field label={t("teacherLessonPlan.fieldDifferentiation")}><textarea value={differentiation} onChange={(event) => setDifferentiation(event.target.value)} className={inputClass} rows={2} placeholder={t("teacherLessonPlan.differentiationPlaceholder")}/></Field>
          <Field label={t("teacherLessonPlan.fieldExtension")}><textarea value={extension} onChange={(event) => setExtension(event.target.value)} className={inputClass} rows={2} placeholder={t("teacherLessonPlan.extensionPlaceholder")}/></Field>
        </div>
      </Section>

      {formError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{formError}</div>}
      {createPlan.isPending && <p role="status" className="text-sm text-slate-600">{t("teacherLessonPlan.savingLibrary")}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3"><Link to="/teacher/content" className="text-sm font-semibold text-slate-600 underline">{t("teacherLessonPlan.openLibrary")}</Link><button type="submit" disabled={createPlan.isPending || !organizationId || alignmentQueriesFailed || alignmentQueriesPending || existingContentQuery.isPending || existingContentQuery.isError} className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"><Save size={17}/>{createPlan.isPending ? "Saving plan…" : "Save lesson plan draft"}</button></div>
      {existingContentQuery.isError && <p className="text-sm text-red-700">{t("teacherLessonPlan.duplicateError")}</p>}
      <p className="text-xs text-slate-500">{t("teacherLessonPlan.draftNotice")}</p>
    </form>
  </div>;
}
