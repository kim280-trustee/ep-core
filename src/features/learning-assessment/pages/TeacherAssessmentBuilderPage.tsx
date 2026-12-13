import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowLeft, CheckCircle2, ClipboardCheck, FileQuestion, Plus, Send } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { useTranslation } from "@/core/i18n";
import { learningAssessmentService } from "../services/learning-assessment.service";
import { learningTeacherService } from "@/features/learning-teacher/services/learning-teacher.service";
import { learningContentService } from "@/features/learning-content";
import type { LearningAssessmentType } from "../types/learning-assessment.types";

const assessmentTypes: LearningAssessmentType[] = ["diagnostic", "practice", "assignment", "quiz", "test", "mock_exam", "competition"];
const assessmentTypeTranslationKeys: Record<LearningAssessmentType, string> = {
  diagnostic: "assessmentBuilder.typeDiagnostic",
  practice: "assessmentBuilder.typePractice",
  assignment: "assessmentBuilder.typeAssignment",
  quiz: "assessmentBuilder.typeQuiz",
  test: "assessmentBuilder.typeTest",
  mock_exam: "assessmentBuilder.typeMock",
  competition: "assessmentBuilder.typeCompetition",
  other: "assessmentBuilder.typeOther",
};

type PublishedQuestionOption = {
  id: string;
  code: string;
  type: "single_choice" | "true_false" | "short_answer";
  prompt: string;
  versionId: string;
};

export default function TeacherAssessmentBuilderPage() {
  const { user } = useAuth();
  const { t, language } = useTranslation();
  const tx = (en: string, th: string) => language === "th" ? th : en;
  const queryClient = useQueryClient();
  const [classGroupId, setClassGroupId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [assessmentCode, setAssessmentCode] = useState("");
  const [assessmentTitle, setAssessmentTitle] = useState("");
  const [assessmentDescription, setAssessmentDescription] = useState("");
  const [assessmentType, setAssessmentType] = useState<LearningAssessmentType>("diagnostic");
  const [activeAssessmentId, setActiveAssessmentId] = useState("");
  const [selectedVersionIds, setSelectedVersionIds] = useState<string[]>([]);
  const [questionSearch, setQuestionSearch] = useState("");
  const [questionTypeFilter, setQuestionTypeFilter] = useState<"all" | "single_choice" | "true_false" | "short_answer">("all");
  const [message, setMessage] = useState<{ kind: "success" | "error" | "info"; text: string } | null>(null);

  const classesQuery = useQuery({
    queryKey: ["learning", "teacher-classes", user?.id],
    queryFn: () => learningTeacherService.listTeacherClasses(user!.id),
    enabled: Boolean(user?.id),
  });
  const activeClassGroupId = classGroupId || classesQuery.data?.[0]?.classGroup.id || "";
  const selectedClass = classesQuery.data?.find((item) => item.classGroup.id === activeClassGroupId);
  const organizationId = selectedClass?.membership.organizationId;
  const selectedSubjectId = subjectId || selectedClass?.subjects[0]?.subjectId || "";

  const assessmentsQuery = useQuery({
    queryKey: ["learning", "assessment-builder", "assessments", organizationId],
    queryFn: () => learningAssessmentService.listAssessments(organizationId),
    enabled: Boolean(organizationId),
  });
  const questionsQuery = useQuery({
    queryKey: ["learning", "assessment-builder", "questions", organizationId, activeClassGroupId, selectedSubjectId],
    queryFn: async (): Promise<PublishedQuestionOption[]> => {
      if (!organizationId || !selectedClass || !selectedSubjectId) return [];
      const skills = await learningContentService.listSkills(selectedSubjectId);
      const topicsBySkill = await Promise.all(skills.map((skill) => learningContentService.listTopics(skill.id)));
      const topics = topicsBySkill.flat();
      const objectivesByTopic = await Promise.all(topics.map((topic) => learningContentService.listObjectives(topic.id)));
      const objectives = objectivesByTopic.flat();
      const alignments = await learningContentService.listAlignments(
        undefined,
        selectedClass.classGroup.curriculumId,
        selectedClass.classGroup.gradeLevelId,
      );
      const alignedObjectiveIds = new Set(alignments.map((alignment) => alignment.objectiveId));
      const subjectObjectiveIds = new Set(objectives.map((objective) => objective.id));
      const eligible = (await learningAssessmentService.listQuestions(organizationId)).filter(
        (question) =>
          question.status === "published" &&
          (question.questionType === "single_choice" || question.questionType === "true_false" || question.questionType === "short_answer"),
      );
      if (!eligible.length) return [];

      // Fetch all published versions and objective mappings in bounded batches,
      // rather than issuing two additional requests for every question.
      const versions = await learningAssessmentService.listPublishedQuestionVersionsForQuestions(eligible.map((question) => question.id));
      const latestVersionByQuestion = new Map<string, (typeof versions)[number]>();
      for (const version of versions) {
        if (!latestVersionByQuestion.has(version.questionId)) latestVersionByQuestion.set(version.questionId, version);
      }
      const latestVersions = [...latestVersionByQuestion.values()];
      const mappings = await learningAssessmentService.listQuestionObjectivesForVersions(latestVersions.map((version) => version.id));
      const objectiveIdsByVersion = new Map<string, string[]>();
      for (const mapping of mappings) {
        const objectiveIds = objectiveIdsByVersion.get(mapping.questionVersionId) ?? [];
        objectiveIds.push(mapping.objectiveId);
        objectiveIdsByVersion.set(mapping.questionVersionId, objectiveIds);
      }

      return eligible.flatMap((question) => {
        const version = latestVersionByQuestion.get(question.id);
        if (
          !version ||
          version.curriculumId !== selectedClass.classGroup.curriculumId ||
          version.gradeLevelId !== selectedClass.classGroup.gradeLevelId ||
          version.subjectId !== selectedSubjectId
        ) return [];
        const objectiveIds = objectiveIdsByVersion.get(version.id) ?? [];
        if (!objectiveIds.length || objectiveIds.some((id) => !subjectObjectiveIds.has(id) || !alignedObjectiveIds.has(id))) return [];
        return [{
          id: question.id,
          code: question.code,
          type: question.questionType as "single_choice" | "true_false" | "short_answer",
          prompt: typeof version.prompt.text === "string" ? version.prompt.text : question.code,
          versionId: version.id,
        }];
      });
    },
    enabled: Boolean(organizationId && selectedClass && selectedSubjectId),
  });
  const activeAssessment = assessmentsQuery.data?.find((assessment) => assessment.id === activeAssessmentId);
  const activeAssessmentQuestionsQuery = useQuery({
    queryKey: ["learning", "assessment-builder", "assessment-questions", activeAssessmentId],
    queryFn: () => learningAssessmentService.listAssessmentQuestions(activeAssessmentId),
    enabled: Boolean(activeAssessmentId),
  });

  const selectedQuestionOptions = useMemo(
    () => (questionsQuery.data ?? []).filter((question) => selectedVersionIds.includes(question.versionId)),
    [questionsQuery.data, selectedVersionIds],
  );
  const existingVersionIds = new Set((activeAssessmentQuestionsQuery.data ?? []).map((item) => item.questionVersionId));
  const pendingQuestionOptions = selectedQuestionOptions.filter((question) => !existingVersionIds.has(question.versionId));
  const normalizedQuestionSearch = questionSearch.trim().toLocaleLowerCase();
  const visibleQuestionOptions = (questionsQuery.data ?? []).filter((question) => {
    const matchesSearch = !normalizedQuestionSearch || [question.code, question.prompt].some((value) => value.toLocaleLowerCase().includes(normalizedQuestionSearch));
    return matchesSearch && (questionTypeFilter === "all" || question.type === questionTypeFilter);
  });
  const draftAssessments = (assessmentsQuery.data ?? []).filter((assessment) => assessment.status !== "published");
  const publishedAssessments = (assessmentsQuery.data ?? []).filter((assessment) =>
    assessment.status === "published" &&
    assessment.curriculumId === selectedClass?.classGroup.curriculumId &&
    assessment.gradeLevelId === selectedClass?.classGroup.gradeLevelId &&
    assessment.subjectId === selectedSubjectId
  );

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!user || !organizationId || !selectedClass || !selectedSubjectId) throw new Error("Select a class with an active subject first.");
      const normalizedCode = assessmentCode.trim().toUpperCase();
      if (!normalizedCode || !assessmentTitle.trim()) throw new Error("Assessment code and title are required.");
      if ((assessmentsQuery.data ?? []).some((item) => item.code.toUpperCase() === normalizedCode)) {
        throw new Error("That assessment code already exists in this organization. Choose another code.");
      }
      return learningAssessmentService.createAssessment({
        organizationId,
        code: normalizedCode,
        title: assessmentTitle.trim(),
        description: assessmentDescription.trim() || null,
        assessmentType,
        languageCode: "en",
        curriculumId: selectedClass!.classGroup.curriculumId,
        gradeLevelId: selectedClass!.classGroup.gradeLevelId,
        subjectId: selectedSubjectId,
        createdBy: user.id,
      });
    },
    onSuccess: async (assessment) => {
      setActiveAssessmentId(assessment.id);
      setAssessmentCode("");
      setAssessmentTitle("");
      setAssessmentDescription("");
      setSelectedVersionIds([]);
      setMessage({ kind: "success", text: t("assessmentBuilder.created") });
      await queryClient.invalidateQueries({ queryKey: ["learning", "assessment-builder", "assessments"] });
      await queryClient.invalidateQueries({ queryKey: ["learning", "authoring", "assessments"] });
    },
    onError: (error: Error) => setMessage({ kind: "error", text: error.message }),
  });

  const addQuestionsMutation = useMutation({
    mutationFn: async () => {
      if (!activeAssessment || activeAssessment.status === "published") {
        throw new Error("Choose an unpublished draft assessment before adding questions.");
      }
      if (activeAssessment.curriculumId !== selectedClass?.classGroup.curriculumId || activeAssessment.gradeLevelId !== selectedClass?.classGroup.gradeLevelId || activeAssessment.subjectId !== selectedSubjectId) {
        throw new Error("This draft does not match the selected class, grade and subject. Create a new draft for this academic scope; the existing draft has been left unchanged.");
      }
      if (!pendingQuestionOptions.length) {
        throw new Error("Select at least one published question that is not already attached.");
      }
      return learningAssessmentService.addAssessmentQuestions({
        assessmentId: activeAssessment.id,
        questions: pendingQuestionOptions.map((question) => ({
          questionVersionId: question.versionId,
          points: 1,
          required: true,
        })),
      });
    },
    onSuccess: async (added) => {
      setMessage({ kind: "success", text: added ? `Added ${added} question(s). Each question is worth 1 point; publish when the draft is ready.` : "Those questions are already attached to this assessment." });
      await queryClient.invalidateQueries({ queryKey: ["learning", "assessment-builder", "assessment-questions", activeAssessmentId] });
      await queryClient.invalidateQueries({ queryKey: ["learning", "assessment-builder", "assessments"] });
    },
    onError: (error: Error) => {
      setMessage({ kind: "error", text: `Questions could not all be added. The draft is preserved; select the same questions and retry safely. ${error.message}` });
      void queryClient.invalidateQueries({ queryKey: ["learning", "assessment-builder", "assessment-questions", activeAssessmentId] });
    },
  });

  const publishMutation = useMutation({
    mutationFn: async () => {
      if (!activeAssessment || activeAssessment.status === "published") throw new Error("Choose an unpublished draft assessment.");
      if (activeAssessment.curriculumId !== selectedClass?.classGroup.curriculumId || activeAssessment.gradeLevelId !== selectedClass?.classGroup.gradeLevelId || activeAssessment.subjectId !== selectedSubjectId) {
        throw new Error("This draft does not match the selected class, grade and subject. Create a new draft for this academic scope.");
      }
      return learningAssessmentService.publishAssessment(activeAssessment.id, user!.id);
    },
    onSuccess: async () => {
      setMessage({ kind: "success", text: t("assessmentBuilder.published") });
      await queryClient.invalidateQueries({ queryKey: ["learning", "assessment-builder", "assessments"] });
      await queryClient.invalidateQueries({ queryKey: ["learning", "authoring", "assessments"] });
    },
    onError: (error: Error) => setMessage({ kind: "error", text: error.message }),
  });

  if (!user) return <Panel title={t("assessmentBuilder.title")}><p>{t("assessmentBuilder.signIn")}</p></Panel>;
  if (classesQuery.isPending) return <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />;
  if (classesQuery.isError) return <Panel title={t("assessmentBuilder.title")}><p>{t("assessmentBuilder.classError")}</p></Panel>;
  if (!classesQuery.data?.length) return <Panel title={t("assessmentBuilder.title")}><p>{t("assessmentBuilder.noClasses")}</p></Panel>;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <Link to="/teacher" className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-900"><ArrowLeft size={16} />{t("assessmentBuilder.back")}</Link>
        <div className="mt-3 flex items-start gap-3">
          <span className="rounded-2xl bg-indigo-100 p-3 text-indigo-700"><ClipboardCheck size={24} /></span>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{t("assessmentBuilder.title")}</h1>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">{t("assessmentBuilder.intro")}</p>
          </div>
        </div>
      </header>

      {message && (
        <div role={message.kind === "error" ? "alert" : "status"} className={`flex items-start gap-3 rounded-xl border p-4 text-sm ${message.kind === "error" ? "border-red-200 bg-red-50 text-red-800" : message.kind === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-blue-200 bg-blue-50 text-blue-800"}`}>
          {message.kind === "error" ? <AlertCircle size={18} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={18} className="mt-0.5 shrink-0" />}
          <span>{message.text}</span>
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="font-semibold text-slate-900">{t("assessmentBuilder.context")}</h2>
        <label className="mt-3 block max-w-xl space-y-2">
          <span className="text-sm font-medium text-slate-700">{t("assessmentBuilder.class")}</span>
          <select value={activeClassGroupId} onChange={(event) => { setClassGroupId(event.target.value); setSubjectId(""); setActiveAssessmentId(""); setSelectedVersionIds([]); setMessage(null); }} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm">
            {classesQuery.data.map((item) => <option key={item.classGroup.id} value={item.classGroup.id}>{item.classGroup.name}</option>)}
          </select>
        </label>
        <label className="mt-3 block max-w-xl space-y-2">
          <span className="text-sm font-medium text-slate-700">{t("learningAudit.subject")}</span>
          <select value={selectedSubjectId} onChange={(event) => { setSubjectId(event.target.value); setActiveAssessmentId(""); setSelectedVersionIds([]); setMessage(null); }} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" disabled={!selectedClass?.subjects.length}>
            {selectedClass?.subjects.map((item) => <option key={item.subjectId} value={item.subjectId}>{item.subject.name}</option>)}
          </select>
          {!selectedClass?.subjects.length && <span className="text-xs text-amber-700">{t("learningAudit.noClassSubjects")}</span>}
        </label>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{t("assessmentBuilder.createHeading")}</h2>
            <p className="mt-1 text-sm text-slate-500">{t("assessmentBuilder.createHelp")}</p>
          </div>
          <form onSubmit={(event) => { event.preventDefault(); setMessage(null); createMutation.mutate(); }} className="space-y-4">
            <Field label={t("assessmentBuilder.code")}><input required value={assessmentCode} onChange={(event) => setAssessmentCode(event.target.value)} className="input" placeholder="ENG-M1-DIAG-001" /></Field>
            <Field label={t("assessmentBuilder.createTitle")}><input required value={assessmentTitle} onChange={(event) => setAssessmentTitle(event.target.value)} className="input" placeholder={tx("Present simple diagnostic","แบบประเมินวินิจฉัยเรื่อง Present Simple")} /></Field>
            <Field label={t("assessmentBuilder.type")}><select value={assessmentType} onChange={(event) => setAssessmentType(event.target.value as LearningAssessmentType)} className="input">{assessmentTypes.map((type) => <option key={type} value={type}>{t(assessmentTypeTranslationKeys[type])}</option>)}</select></Field>
            <Field label={t("assessmentBuilder.instructions")}><textarea value={assessmentDescription} onChange={(event) => setAssessmentDescription(event.target.value)} rows={3} className="input" placeholder={t("assessmentBuilder.instructionsPlaceholder")} /></Field>
            <button type="submit" disabled={createMutation.isPending || !organizationId || !selectedSubjectId} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
              <Plus size={16} />{createMutation.isPending ? t("assessmentBuilder.creating") : t("assessmentBuilder.createDraftAction")}
            </button>
          </form>

          <div className="border-t border-slate-200 pt-4">
            <h3 className="font-semibold text-slate-900">{t("assessmentBuilder.continueDraft")}</h3>
            {assessmentsQuery.isError ? <p className="mt-2 text-sm text-red-700">{t("assessmentBuilder.loadError")}</p> : (
              <>
              <div className="mt-3 space-y-2">
                {draftAssessments.map((assessment) => (
                  <div key={assessment.id} className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${assessment.id === activeAssessmentId ? "border-indigo-300 bg-indigo-50" : "border-slate-200"}`}>
                    <div className="min-w-0"><p className="truncate font-semibold text-slate-900">{assessment.title}</p><p className="text-xs text-slate-500">{assessment.code} · {t(assessmentTypeTranslationKeys[assessment.assessmentType])}</p></div>
                    <button type="button" disabled={assessment.curriculumId !== selectedClass?.classGroup.curriculumId || assessment.gradeLevelId !== selectedClass?.classGroup.gradeLevelId || assessment.subjectId !== selectedSubjectId} onClick={() => { setActiveAssessmentId(assessment.id); setSelectedVersionIds([]); setMessage({ kind: "info", text: `${t("assessmentBuilder.editingDraft")}: ${assessment.title}` }); }} className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40">{assessment.curriculumId !== selectedClass?.classGroup.curriculumId || assessment.gradeLevelId !== selectedClass?.classGroup.gradeLevelId || assessment.subjectId !== selectedSubjectId ? "Different academic scope" : t("assessmentBuilder.continue")}</button>
                  </div>
                ))}
                {!draftAssessments.length && <p className="text-sm text-slate-500">{t("assessmentBuilder.noDrafts")}</p>}
              </div>
              {publishedAssessments.length > 0 && (
                <div className="mt-5 border-t border-slate-200 pt-4">
                  <h4 className="text-sm font-semibold text-slate-900">{t("learningAudit.publishedWrittenAssessments")}</h4>
                  <div className="mt-2 space-y-2">
                    {publishedAssessments.map((assessment) => (
                      <div key={assessment.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">{assessment.title}</p>
                          <p className="text-xs text-slate-500">{assessment.code}</p>
                        </div>
                        <Link to={`/teacher/assessments/${assessment.id}/review`} className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">{t("learningAudit.reviewResponses")}</Link>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              </>
            )}
          </div>
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{t("assessmentBuilder.addHeading")}</h2>
            <p className="mt-1 text-sm text-slate-500">{t("assessmentBuilder.addHelp")}</p>
          </div>
          {activeAssessment ? (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">{t("assessmentBuilder.activeDraft")}</p>
              <p className="mt-1 font-semibold text-slate-900">{activeAssessment.title}</p>
              <p className="text-sm text-slate-600">{activeAssessment.code} · {t(assessmentTypeTranslationKeys[activeAssessment.assessmentType])}</p>
              {activeAssessment.status === "published" && <p className="mt-1 text-sm font-semibold text-emerald-700">{t("assessmentBuilder.readOnly")}</p>}
            </div>
          ) : <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">{t("assessmentBuilder.chooseDraft")}</p>}

          {questionsQuery.isPending ? <div className="h-32 animate-pulse rounded-xl bg-slate-100" /> : questionsQuery.isError ? (
            <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{t("assessmentBuilder.publishedQuestionsLoadError")}</p>
          ) : (
            <>
              <div className="mb-3 grid gap-2 sm:grid-cols-[1fr_auto]">
                <label className="text-sm font-medium text-slate-700">{t("assessmentBuilder.searchQuestions")}
                  <input type="search" value={questionSearch} onChange={(event) => setQuestionSearch(event.target.value)} placeholder={t("assessmentBuilder.searchPlaceholder")} className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 font-normal" />
                </label>
                <label className="text-sm font-medium text-slate-700">{t("assessmentBuilder.questionType")}
                  <select value={questionTypeFilter} onChange={(event) => setQuestionTypeFilter(event.target.value as typeof questionTypeFilter)} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-normal"><option value="all">{t("assessmentBuilder.allTypes")}</option><option value="single_choice">{t("questionBank.single")}</option><option value="true_false">{t("questionBank.trueFalse")}</option><option value="short_answer">{t("learningAudit.shortAnswerMarked")}</option></select>
                </label>
                <p className="text-xs text-slate-500 sm:col-span-2" aria-live="polite">{t("assessmentBuilder.showing")} {visibleQuestionOptions.length} {t("assessmentBuilder.ofCount")} {questionsQuery.data?.length ?? 0} {t("assessmentBuilder.questions")} · {selectedVersionIds.length} {t("assessmentBuilder.selected")} · {pendingQuestionOptions.length} {t("assessmentBuilder.readyToAdd")}</p>
                {(questionSearch || questionTypeFilter !== "all" || selectedVersionIds.length > 0) && <div className="flex flex-wrap gap-2 sm:col-span-2"><button type="button" onClick={() => { setQuestionSearch(""); setQuestionTypeFilter("all"); }} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold">{t("assessmentBuilder.clearFilters")}</button>{selectedVersionIds.length > 0 && <button type="button" onClick={() => setSelectedVersionIds([])} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold">{t("assessmentBuilder.clearSelection")}</button>}</div>}
              </div>
              <div className="max-h-[28rem] space-y-2 overflow-y-auto pr-1">
              {visibleQuestionOptions.map((question) => {
                const checked = selectedVersionIds.includes(question.versionId);
                const attached = existingVersionIds.has(question.versionId);
                return (
                  <label key={question.versionId} className={`flex gap-3 rounded-xl border p-3 ${attached ? "border-emerald-200 bg-emerald-50/60" : checked ? "border-indigo-300 bg-indigo-50/60" : "border-slate-200"}`}>
                    <input type="checkbox" checked={checked} disabled={!activeAssessment || activeAssessment.status === "published" || attached} onChange={(event) => setSelectedVersionIds((current) => event.target.checked ? [...current, question.versionId] : current.filter((id) => id !== question.versionId))} className="mt-1 size-4 accent-indigo-600" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-semibold text-slate-500">{question.code} · {question.type === "single_choice" ? t("questionBank.single") : question.type === "true_false" ? t("questionBank.trueFalse") : "Short answer · teacher-marked"}{attached ? ` · ${t("assessmentBuilder.alreadyAttached")}` : ""}</span>
                      <span className="mt-1 block text-sm font-medium text-slate-900">{question.prompt}</span>
                    </span>
                  </label>
                );
              })}
              {!questionsQuery.data?.length && <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">{t("learningAudit.noPublishedQuestions")} <Link className="font-semibold underline" to="/teacher/question-bank">{t("assessmentBuilder.questionBank")}</Link>{" "}{t("assessmentBuilder.first")}</p>}
              {Boolean(questionsQuery.data?.length) && !visibleQuestionOptions.length && <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">{t("assessmentBuilder.noMatches")}</p>}
              </div>
            </>
          )}

          <div className="flex flex-wrap gap-3 border-t border-slate-200 pt-4">
            <button type="button" onClick={() => addQuestionsMutation.mutate()} disabled={!activeAssessment || activeAssessment.status === "published" || !pendingQuestionOptions.length || addQuestionsMutation.isPending} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
              <Plus size={16} />{addQuestionsMutation.isPending ? t("assessmentBuilder.adding") : `${t("assessmentBuilder.addSelected")} (${pendingQuestionOptions.length})`}
            </button>
            <button type="button" onClick={() => publishMutation.mutate()} disabled={!activeAssessment || activeAssessment.status === "published" || !(activeAssessmentQuestionsQuery.data?.length) || publishMutation.isPending} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 disabled:opacity-50">
              <Send size={16} />{publishMutation.isPending ? t("assessmentBuilder.publishing") : t("assessmentBuilder.publish")}
            </button>
          </div>
          {activeAssessment && (
            <div className="rounded-xl border border-slate-200 p-3">
              <h3 className="font-semibold text-slate-900">{t("assessmentBuilder.attachedQuestions")} ({activeAssessmentQuestionsQuery.data?.length ?? 0})</h3>
              {activeAssessmentQuestionsQuery.isPending ? <p className="mt-2 text-sm text-slate-500">{t("assessmentBuilder.loadingAttached")}</p> : (
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-600">
                  {(activeAssessmentQuestionsQuery.data ?? []).map((item) => <li key={item.id}>{t("assessmentBuilder.attachedQuestion")} {item.sequenceNo} · {item.points} {t("assessmentBuilder.pointEach")}</li>)}
                </ol>
              )}
            </div>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-3"><FileQuestion size={20} className="text-slate-500" /><div><h2 className="font-semibold text-slate-900">{t("assessmentBuilder.next")}</h2><p className="mt-1 text-sm text-slate-500">{t("assessmentBuilder.nextHelp")}</p></div></div>
        <Link to="/teacher/authoring" className="mt-4 inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-800"><ClipboardCheck size={16} />{t("assessmentBuilder.openAuthoring")}</Link>
      </section>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block space-y-2"><span className="text-sm font-semibold text-slate-700">{label}</span>{children}</label>;
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="rounded-2xl border border-slate-200 bg-white p-5"><h1 className="text-xl font-bold text-slate-900">{title}</h1><div className="mt-3 text-sm text-slate-600">{children}</div></section>;
}
