import { useMutation, useQuery } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { AlertCircle, Copy, Download, FileJson, Sparkles } from "lucide-react";
import { useAuth } from "@/core/auth";
import { useTranslation } from "@/core/i18n/useTranslation";
import { supabase } from "@/core/infrastructure/supabase/client";
import { learningTeacherService } from "../services/learning-teacher.service";
import { learningContentService } from "@/features/learning-content";

type MaterialFormat = "lesson" | "worksheet" | "quiz" | "lesson_plan" | "differentiated_pack" | "exam" | "marking_feedback";
type DraftRequest = {
  organizationId: string;
  subject: string;
  gradeLevel: string;
  topic: string;
  objective: string;
  format: MaterialFormat;
  language: "English" | "Thai" | "English and Thai";
  difficulty: "beginner" | "developing" | "on_level" | "stretch";
  country: string;
  educationSystem: string;
  curriculumReference: string;
  durationMinutes: number;
  priorKnowledge: string;
  availableMaterials: string;
  teacherNeeds: string;
  curriculumId: string;
  gradeLevelId: string;
  subjectId: string;
  skillId: string;
  topicId: string;
  objectiveId: string;
  questionCount: number;
  totalMarks: number;
  examDurationMinutes: number;
  maxMarks: number;
};
function cleanTeacherAiDraft(input: string): string {
  return input
    .replace(/\\?<br\s*\/?\s*>/gi, "\n")
    .replace(/\\([#*|])/g, "$1")
    .replace(/\$\\+rightarrow\$/gi, "→")
    .replace(/\\+rightarrow/gi, "→")
    .replace(/\\{2,}/g, "________")
    .replace(/\$+/g, "")
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed || /^[-*_]{3,}$/.test(trimmed) || /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(trimmed)) return "";
      const cleanedLine = line
        .replace(/^\s{0,3}#{1,6}\s+/, "")
        .replace(/^\s*[-+]\s+/, "• ")
        .replace(/^\s*\*\s+/, "• ")
        .replace(/\*\*(.*?)\*\*/g, "$1")
        .replace(/__(.*?)__/g, "$1")
        .replace(/(?<!\w)\*(.*?)\*(?!\w)/g, "$1")
        .replace(/(?<!\w)_(.*?)_(?!\w)/g, "$1")
        .replace(/\s*\|\s*/g, "   •   ")
        .trimEnd();
      return line.includes("|")
        ? cleanedLine.replace(/^\s*•\s*/, "").replace(/\s*•\s*$/, "")
        : cleanedLine;
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

type DraftResponse = {
  draft: string;
  model?: string;
  requiresTeacherReview: true;
  truncated?: boolean;
  usage?: {
    usedLast24Hours: number;
    dailyLimit: number;
    remainingRequests: number;
    resetAt: string | null;
  };
};

export default function TeacherAIAssistantPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [classGroupId, setClassGroupId] = useState("");
  const [subject, setSubject] = useState("English");
  const [gradeLevel, setGradeLevel] = useState("M1");
  const [topic, setTopic] = useState("");
  const [objective, setObjective] = useState("");
  const [format, setFormat] = useState<MaterialFormat>("lesson");
  const [language, setLanguage] = useState<DraftRequest["language"]>("English");
  const [difficulty, setDifficulty] = useState<DraftRequest["difficulty"]>("developing");
  const [country, setCountry] = useState("Thailand");
  const [educationSystem, setEducationSystem] = useState("MEP");
  const [curriculumReference, setCurriculumReference] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("50");
  const [priorKnowledge, setPriorKnowledge] = useState("");
  const [availableMaterials, setAvailableMaterials] = useState("");
  const [teacherNeeds, setTeacherNeeds] = useState("");
  const [questionCount, setQuestionCount] = useState("20");
  const [totalMarks, setTotalMarks] = useState("50");
  const [examDurationMinutes, setExamDurationMinutes] = useState("60");
  const [studentResponse, setStudentResponse] = useState("");
  const [markingCriteria, setMarkingCriteria] = useState("");
  const [markingSourceChanged, setMarkingSourceChanged] = useState(false);
  const [maxMarks, setMaxMarks] = useState("10");
  const [curriculumId, setCurriculumId] = useState("");
  const [gradeLevelId, setGradeLevelId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [skillId, setSkillId] = useState("");
  const [topicId, setTopicId] = useState("");
  const [objectiveId, setObjectiveId] = useState("");

  const [copyMessage, setCopyMessage] = useState("");
  const [quotaUsage, setQuotaUsage] = useState<DraftResponse["usage"]>();
  // Keep learner work out of React Query mutation variables/cache; send it only in the request body.
  const markingInputRef = useRef<{ studentResponse: string; markingCriteria: string } | null>(null);

  const classes = useQuery({
    queryKey: ["learning", "teacher-ai-classes", user?.id],
    queryFn: () => learningTeacherService.listTeacherClasses(user!.id),
    enabled: Boolean(user?.id),
  });
  const selectedClass = classes.data?.find((item) => item.classGroup.id === classGroupId)
    ?? classes.data?.[0];
  const organizationId = selectedClass?.classGroup.organizationId?.trim()
    || selectedClass?.membership.organizationId?.trim()
    || "";

  const curricula = useQuery({
    queryKey: ["learning", "curricula"],
    queryFn: () => learningContentService.listCurricula(),
    enabled: Boolean(user?.id),
  });
  const gradeLevels = useQuery({
    queryKey: ["learning", "grade-levels", curriculumId],
    queryFn: () => learningContentService.listGradeLevels(curriculumId),
    enabled: Boolean(curriculumId),
  });
  const subjects = useQuery({
    queryKey: ["learning", "subjects", curriculumId],
    queryFn: () => learningContentService.listSubjects(curriculumId),
    enabled: Boolean(curriculumId),
  });
  const skills = useQuery({
    queryKey: ["learning", "skills", subjectId],
    queryFn: () => learningContentService.listSkills(subjectId),
    enabled: Boolean(subjectId),
  });
  const topics = useQuery({
    queryKey: ["learning", "topics", skillId],
    queryFn: () => learningContentService.listTopics(skillId),
    enabled: Boolean(skillId),
  });
  const objectives = useQuery({
    queryKey: ["learning", "objectives", topicId],
    queryFn: () => learningContentService.listObjectives(topicId),
    enabled: Boolean(topicId),
  });
  const objectiveAlignments = useQuery({
    queryKey: ["learning", "objective-alignments", curriculumId, gradeLevelId],
    queryFn: () => learningContentService.listAlignments(undefined, curriculumId, gradeLevelId),
    enabled: Boolean(curriculumId && gradeLevelId),
  });
  const alignedObjectiveIds = useMemo(() => new Set((objectiveAlignments.data ?? []).map((item) => item.objectiveId)), [objectiveAlignments.data]);

  const generate = useMutation({
    mutationFn: async (request: DraftRequest): Promise<DraftResponse> => {
      try {
        const privateMarkingInput = markingInputRef.current;
        const body = request.format === "marking_feedback"
          ? {
              ...request,
              studentResponse: privateMarkingInput?.studentResponse ?? "",
              markingCriteria: privateMarkingInput?.markingCriteria ?? "",
            }
          : request;
        const { data, error } = await supabase.functions.invoke("generate-teaching-material", { body });
        if (error) {
          const context = (error as { context?: { json?: () => Promise<{ error?: string; code?: string; usage?: DraftResponse["usage"] }> } }).context;
          const details = await context?.json?.().catch(() => null);
          if (details?.usage) setQuotaUsage(details.usage);
          const localizedError = details?.code === "MARKING_FEEDBACK_PRIVACY" ? t("teacherAI.markingPrivacyError")
            : details?.code === "MARKING_FEEDBACK_INVALID" ? t("teacherAI.markingInputError")
            : details?.code === "TEACHER_AI_QUOTA_EXCEEDED" ? t("teacherAI.quotaReached")
            : details?.code === "TEACHER_AI_DISABLED" || details?.code === "TEACHER_AI_PAUSED" ? t("teacherAI.disabled")
            : details?.code === "TEACHER_AI_NOT_CONFIGURED" || details?.code === "TEACHER_AI_PROVIDER_UNSUPPORTED" ? t("teacherAI.notConfigured")
            : details?.code === "TEACHER_ASSIGNMENT_REQUIRED" ? t("teacherAI.teacherAccessRequired")
            : details?.code === "TEACHER_AI_REQUEST_TOO_LARGE" ? t("teacherAI.requestTooLarge")
            : details?.code === "TEACHER_AI_PROVIDER_TIMEOUT" ? t("teacherAI.providerTimeout")
            : details?.code === "TEACHER_AI_INVALID_PROVIDER_RESPONSE" || details?.code === "TEACHER_AI_EMPTY_PROVIDER_RESPONSE" ? t("teacherAI.providerInvalidResponse")
            : details?.code === "TEACHER_AI_PROVIDER_ERROR" || details?.code === "TEACHER_AI_GENERATION_FAILED" ? t("teacherAI.providerError")
            : null;
          throw new Error(localizedError || t("teacherAI.generateError"));
        }
        if (!data || typeof data.draft !== "string" || !data.draft.trim()) {
          throw new Error(t("teacherAI.invalidDraft"));
        }
        const draftResponse = data as DraftResponse;
        setQuotaUsage(draftResponse.usage);
        return draftResponse;
      } finally {
        // The Edge Function has received the source text; clear every short-lived client copy.
        markingInputRef.current = null;
        setStudentResponse("");
        setMarkingCriteria("");
      }
    },
  });

  const generatedRequest = generate.variables;
  const currentUsage = generate.data?.usage ?? quotaUsage;
  const currentFormRequest: DraftRequest = {
    organizationId,
    subject: subject.trim(),
    gradeLevel: gradeLevel.trim(),
    topic: topic.trim(),
    objective: objective.trim(),
    format,
    language,
    difficulty,
    country: country.trim(),
    educationSystem: educationSystem.trim(),
    curriculumReference: curriculumReference.trim(),
    durationMinutes: Number(durationMinutes),
    priorKnowledge: priorKnowledge.trim(),
    availableMaterials: availableMaterials.trim(),
    teacherNeeds: teacherNeeds.trim(),
    curriculumId,
    gradeLevelId,
    subjectId,
    skillId,
    topicId,
    objectiveId,
    questionCount: Number(questionCount),
    totalMarks: Number(totalMarks),
    examDurationMinutes: Number(examDurationMinutes),
    maxMarks: Number(maxMarks),
  };
  const draftMatchesCurrentRequest = Boolean(
    generate.data?.draft
    && generatedRequest
    && !(generatedRequest.format === "marking_feedback" && markingSourceChanged)
    && (Object.keys(generatedRequest) as (keyof DraftRequest)[])
      .every((key) => generatedRequest[key] === currentFormRequest[key]),
  );

  const saveDraft = useMutation({
    mutationFn: async () => {
      const request = generate.variables;
      const generatedDraft = generate.data?.draft ? cleanTeacherAiDraft(generate.data.draft) : undefined;
      if (!user?.id || !organizationId || !generatedDraft?.trim()) {
        throw new Error(t("teacherAI.savePrerequisite"));
      }
      if (!request || request.organizationId !== organizationId || !draftMatchesCurrentRequest) {
        throw new Error(t("teacherAI.selectionChanged"));
      }
      const draftFormat = request.format;
      const draftTopic = request?.topic ?? topic.trim();
      const draftLanguage = request?.language ?? language;
      const draftObjectiveId = request?.objectiveId ?? objectiveId;
      const suffix = Date.now().toString(36).toUpperCase();
      const code = `AI-${draftFormat.toUpperCase().replace(/[^A-Z0-9]+/g, "-")}-${suffix}`;
      const formatLabel = draftFormat.split("_").map((part) => part[0].toUpperCase() + part.slice(1)).join(" ");
      const title = `${draftTopic} — ${formatLabel}`;
      if (!request?.curriculumId || !request.gradeLevelId || !request.subjectId || !request.skillId || !request.topicId || !request.objectiveId) {
        throw new Error(t("teacherAI.objectiveRequired"));
      }
      if (request.objectiveId !== objectiveId || request.curriculumId !== curriculumId || request.gradeLevelId !== gradeLevelId || request.subjectId !== subjectId || request.skillId !== skillId || request.topicId !== topicId) {
        throw new Error(t("teacherAI.selectionChanged"));
      }
      if (objectiveAlignments.isPending) {
        throw new Error(t("teacherAI.alignmentPending"));
      }
      if (objectiveAlignments.isError || !alignedObjectiveIds.has(objectiveId)) {
        throw new Error(t("teacherAI.alignmentInvalid"));
      }
      const content = await learningContentService.createContent({
        organizationId,
        code,
        title: title.slice(0, 180),
        contentType: draftFormat === "worksheet" ? "worksheet" : draftFormat === "quiz" || draftFormat === "exam" || draftFormat === "marking_feedback" ? "other" : "lesson",
        languageCode: draftLanguage === "Thai" ? "th" : "en",
        createdBy: user.id,
      });
      // Do not persist the learner's source response or teacher rubric with the saved draft.
      // The generated feedback remains available for teacher review; source work is data-minimized.
      // Persist only structured curriculum/request metadata. Free-text support notes and learner work stay out of the saved context.
      const safeDraftContext = {
        organizationId: request.organizationId,
        subject: request.subject,
        gradeLevel: request.gradeLevel,
        topic: request.topic,
        objective: request.objective,
        format: request.format,
        language: request.language,
        difficulty: request.difficulty,
        country: request.country,
        educationSystem: request.educationSystem,
        curriculumReference: request.curriculumReference,
        durationMinutes: request.durationMinutes,
        curriculumId: request.curriculumId,
        gradeLevelId: request.gradeLevelId,
        subjectId: request.subjectId,
        skillId: request.skillId,
        topicId: request.topicId,
        objectiveId: request.objectiveId,
        questionCount: request.questionCount,
        totalMarks: request.totalMarks,
        examDurationMinutes: request.examDurationMinutes,
        maxMarks: request.maxMarks,
      };
      try {
        await learningContentService.createVersion({
          contentItemId: content.id,
          versionNo: 1,
          changeSummary: "AI-generated draft saved for teacher editing and review; not published.",
          createdBy: user.id,
          body: {
            sections: [{ type: "text", title: "AI-generated draft", body: generatedDraft }],
            aiDraftContext: safeDraftContext,
            requiresTeacherReview: true,
          },
        });
        await learningContentService.addObjective({
          contentItemId: content.id,
          objectiveId: draftObjectiveId,
          sequenceNo: 1,
        });
      } catch (error) {
        // Avoid leaving an empty content item behind if its first version cannot be saved.
        try {
          await learningContentService.deleteContent(content.id);
        } catch (cleanupError) {
          console.error("Unable to clean up incomplete AI draft content item", cleanupError);
        }
        throw error;
      }
      return { id: content.id, title: content.title };
    },
  });

  const handleGenerate = () => {
    saveDraft.reset();
    setCopyMessage("");
    setQuotaUsage(undefined);
    if (!organizationId) {
      markingInputRef.current = null;
      generate.reset();
      return;
    }
    if (!subject.trim() || !gradeLevel.trim() || !topic.trim() || !objective.trim()) return;
    setCopyMessage("");
    setMarkingSourceChanged(false);
    markingInputRef.current = format === "marking_feedback"
      ? { studentResponse: studentResponse.trim(), markingCriteria: markingCriteria.trim() }
      : null;
    generate.mutate({
      organizationId,
      subject: subject.trim(),
      gradeLevel: gradeLevel.trim(),
      topic: topic.trim(),
      objective: objective.trim(),
      format,
      language,
      difficulty,
      country: country.trim(),
      educationSystem: educationSystem.trim(),
      curriculumReference: curriculumReference.trim(),
      durationMinutes: Number(durationMinutes),
      priorKnowledge: priorKnowledge.trim(),
      availableMaterials: availableMaterials.trim(),
      teacherNeeds: teacherNeeds.trim(),
      curriculumId,
      gradeLevelId,
      subjectId,
      skillId,
      topicId,
      objectiveId,
      questionCount: Number(questionCount),
      totalMarks: Number(totalMarks),
      examDurationMinutes: Number(examDurationMinutes),
      maxMarks: Number(maxMarks),
    });
  };

  const copyDraft = async () => {
    if (!generate.data?.draft || !draftMatchesCurrentRequest) return;
    try {
      await navigator.clipboard.writeText(cleanTeacherAiDraft(generate.data.draft));
      setCopyMessage(t("teacherAI.copied"));
    } catch {
      setCopyMessage(t("teacherAI.copyBlocked"));
    }
  };

  // Exports must describe the exact request that produced the visible draft,
  // not form values the teacher may have edited afterwards.
  const exportBaseName = () => {
    const safeTopic = (generatedRequest?.topic ?? topic).trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
    return safeTopic || "ep-learning-material";
  };

  const lessonPackContext = () => {
    const request = generatedRequest;
    return {
      exportedAt: new Date().toISOString(),
      subject: request?.subject ?? subject.trim(),
      gradeLevel: request?.gradeLevel ?? gradeLevel.trim(),
      topic: request?.topic ?? topic.trim(),
      objective: request?.objective ?? objective.trim(),
      materialType: request?.format ?? format,
      language: request?.language ?? language,
      difficulty: request?.difficulty ?? difficulty,
      country: request?.country ?? country.trim(),
      educationSystem: request?.educationSystem ?? educationSystem.trim(),
      curriculumReference: request?.curriculumReference ?? curriculumReference.trim(),
      durationMinutes: request?.durationMinutes ?? Number(durationMinutes),
      questionCount: request?.questionCount ?? Number(questionCount),
      totalMarks: request?.totalMarks ?? Number(totalMarks),
      examDurationMinutes: request?.examDurationMinutes ?? Number(examDurationMinutes),
      maxMarks: request?.maxMarks ?? Number(maxMarks),
      requiresTeacherReview: true as const,
    };
  };

  const downloadTextFile = (filename: string, content: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const downloadMarkdownPack = () => {
    if (!generate.data?.draft || !draftMatchesCurrentRequest) return;
    const context = lessonPackContext();
    const markdown = [
      `# ${context.topic}`,
      "",
      `- **Subject:** ${context.subject}`,
      `- **Grade / level:** ${context.gradeLevel}`,
      `- **Material type:** ${context.materialType.replace("_", " ")}`,
      `- **Language:** ${context.language}`,
      `- **Learning objective:** ${context.objective}`,
      `- **Duration:** ${context.durationMinutes} minutes`,
      `- **Country / system:** ${context.country || "Not specified"} / ${context.educationSystem || "Not specified"}`,
      `- **Curriculum reference:** ${context.curriculumReference || "Not supplied"}`,
      "",
      "> Teacher review required. This AI-generated material has not been independently validated, approved, or published. Verify facts, answer keys, age suitability, and curriculum alignment before classroom use.",
      "",
      "---",
      "",
      cleanTeacherAiDraft(generate.data.draft),
      "",
      "---",
      "",
      `Exported: ${context.exportedAt}`,
    ].join("\n");
    downloadTextFile(`${exportBaseName()}-${generatedRequest?.format ?? format}.md`, markdown, "text/markdown;charset=utf-8");
    setCopyMessage(t("teacherAI.draftCopiedDownload"));
  };

  const downloadWordDocument = () => {
    if (!generate.data?.draft || !draftMatchesCurrentRequest) return;
    const context = lessonPackContext();
    const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const documentHtml = [
      "<!doctype html><html><head><meta charset=\"utf-8\"><title>" + escapeHtml(context.topic) + "</title>",
      "<style>body{font-family:Arial,sans-serif;line-height:1.5;margin:2.2cm;color:#111}h1{font-size:22pt}pre{font-family:Arial,sans-serif;white-space:pre-wrap;overflow-wrap:anywhere} .meta{color:#444;font-size:10pt} .notice{border:1px solid #d97706;padding:10px;margin:16px 0}</style></head><body>",
      "<h1>" + escapeHtml(context.topic) + "</h1>",
      "<p class=\"meta\">" + escapeHtml(context.subject) + " · " + escapeHtml(context.gradeLevel) + " · " + escapeHtml(context.materialType) + " · " + escapeHtml(context.language) + "</p>",
      "<p class=\"notice\"><strong>Teacher review required.</strong> Verify accuracy, answer keys, marking guidance and curriculum alignment before classroom use.</p>",
      "<pre>" + escapeHtml(cleanTeacherAiDraft(generate.data.draft)) + "</pre></body></html>",
    ].join("");
    downloadTextFile(exportBaseName() + "-" + (generatedRequest?.format ?? format) + ".doc", documentHtml, "application/msword;charset=utf-8");
    setCopyMessage(t("teacherAI.wordDownloaded"));
  };

  const downloadJsonPack = () => {
    if (!generate.data?.draft || !draftMatchesCurrentRequest) return;
    const pack = {
      schemaVersion: 1,
      product: "E&P Learning",
      context: lessonPackContext(),
      draft: cleanTeacherAiDraft(generate.data.draft),
      ai: {
        model: generate.data.model ?? null,
        requiresTeacherReview: true,
        usage: generate.data.usage ?? null,
      },
    };
    downloadTextFile(`${exportBaseName()}-${generatedRequest?.format ?? format}.json`, JSON.stringify(pack, null, 2), "application/json;charset=utf-8");
    setCopyMessage(t("teacherAI.jsonDownloaded"));
  };

  const fieldClass = "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";
  const labelClass = "block text-sm font-medium text-slate-700";

  if (!user) {
    return <section className="rounded-2xl border border-slate-200 bg-white p-6"><h1 className="text-xl font-bold">{t("teacherAI.title")}</h1><p className="mt-2 text-sm text-slate-600">{t("teacherAI.signIn")}</p></section>;
  }

  if (classes.isPending) {
    return <div className="h-64 animate-pulse rounded-2xl bg-slate-200" aria-label={t("teacherAI.loading")} />;
  }

  if (classes.isError || !classes.data?.length) {
    return <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6"><h1 className="text-xl font-bold text-slate-900">{t("teacherAI.title")}</h1><p className="mt-2 text-sm text-amber-900">{t("teacherAI.loadError")}</p></section>;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <div className="flex items-center gap-2 text-indigo-700"><Sparkles size={20} /><span className="text-sm font-semibold">{t("teacherAI.tools")}</span></div>
        <h1 className="mt-2 text-2xl font-bold text-slate-950">{t("teacherAI.title")}</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">{t("teacherAI.intro")}</p>
      </header>

      <div className="grid gap-6 print:block lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm print:hidden">
          <h2 className="text-base font-bold text-slate-900">{t("teacherAI.requirements")}</h2>
          <div className="mt-4 space-y-4">
            <label className={labelClass}>{t("teacherAI.teacherClass")}
              <select className={fieldClass} value={selectedClass?.classGroup.id ?? ""} onChange={(event) => setClassGroupId(event.target.value)}>
                {classes.data.map((item) => <option key={item.classGroup.id} value={item.classGroup.id}>{item.classGroup.name}</option>)}
              </select>
            </label>
            <label className={labelClass}>{t("teacherAI.subject")}
              <input className={fieldClass} value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={100} required placeholder={t("teacherAI.subjectPlaceholder")} />
            </label>
            <label className={labelClass}>{t("teacherAI.grade")}
              <input className={fieldClass} value={gradeLevel} onChange={(event) => setGradeLevel(event.target.value)} maxLength={80} required placeholder={t("teacherAI.gradePlaceholder")} />
            </label>
            <label className={labelClass}>{t("teacherAI.topic")}
              <input className={fieldClass} value={topic} onChange={(event) => setTopic(event.target.value)} maxLength={200} required placeholder={t("teacherAI.topicPlaceholder")} />
            </label>
            <label className={labelClass}>{t("teacherAI.objective")}
              <textarea className={fieldClass} value={objective} onChange={(event) => setObjective(event.target.value)} maxLength={500} rows={3} required placeholder={t("teacherAI.objectivePlaceholder")} />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>{t("teacherAI.materialType")}
                <select className={fieldClass} value={format} onChange={(event) => setFormat(event.target.value as MaterialFormat)}>
                  <option value="lesson">{t("teacherAI.lesson")}</option><option value="worksheet">{t("teacherAI.worksheet")}</option><option value="quiz">{t("teacherAI.quiz")}</option><option value="lesson_plan">{t("teacherAI.lessonPlan")}</option><option value="differentiated_pack">{t("teacherAI.differentiatedPack")}</option><option value="exam">{t("teacherAI.examPaper")}</option><option value="marking_feedback">{t("teacherAI.markingFeedback")}</option>
                </select>
              </label>
              <label className={labelClass}>{t("teacherAI.language")}
                <select className={fieldClass} value={language} onChange={(event) => setLanguage(event.target.value as DraftRequest["language"])}>
                  <option value="English">{t("studentUi.english")}</option><option value="Thai">{t("studentUi.thai")}</option><option value="English and Thai">{t("teacherAI.bilingualLanguage")}</option>
                </select>
              </label>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>{t("teacherAI.country")}
                <input className={fieldClass} value={country} onChange={(event) => setCountry(event.target.value)} maxLength={100} placeholder={t("teacherAI.countryPlaceholder")} />
              </label>
              <label className={labelClass}>{t("teacherAI.system")}
                <input className={fieldClass} value={educationSystem} onChange={(event) => setEducationSystem(event.target.value)} maxLength={120} placeholder={t("teacherAI.systemPlaceholder")} />
              </label>
            </div>
            <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div><h3 className="text-sm font-semibold text-slate-800">{t("teacherAI.linkObjectives")}</h3><p className="mt-1 text-xs leading-5 text-slate-600">{t("teacherAI.alignmentHelp")}</p></div>
              <label className={labelClass}>{t("teacherAI.curriculum")}
                <select className={fieldClass} value={curriculumId} onChange={(event) => { setCurriculumId(event.target.value); setGradeLevelId(""); setSubjectId(""); setSkillId(""); setTopicId(""); setObjectiveId(""); }}><option value="">{t("teacherAI.selectCurriculum")}</option>{(curricula.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}{item.version ? ` (${item.version})` : ""}</option>)}</select>
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className={labelClass}>{t("teacherAI.grade")}
                  <select className={fieldClass} value={gradeLevelId} onChange={(event) => { setGradeLevelId(event.target.value); setObjectiveId(""); }} disabled={!curriculumId}><option value="">{t("teacherAI.selectGrade")}</option>{(gradeLevels.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
                </label>
                <label className={labelClass}>{t("teacherAI.subject")}
                  <select className={fieldClass} value={subjectId} onChange={(event) => { setSubjectId(event.target.value); setSkillId(""); setTopicId(""); setObjectiveId(""); }} disabled={!curriculumId}><option value="">{t("teacherAI.selectSubject")}</option>{(subjects.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
                </label>
              </div>
              <label className={labelClass}>{t("teacherAI.skill")}
                <select className={fieldClass} value={skillId} onChange={(event) => { setSkillId(event.target.value); setTopicId(""); setObjectiveId(""); }} disabled={!subjectId}><option value="">{t("teacherAI.selectSkill")}</option>{(skills.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
              </label>
              <label className={labelClass}>{t("teacherAI.topic")}
                <select className={fieldClass} value={topicId} onChange={(event) => { setTopicId(event.target.value); setObjectiveId(""); }} disabled={!skillId}><option value="">{t("teacherAI.selectTopic")}</option>{(topics.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
              </label>
              <label className={labelClass}>{t("teacherAI.objective")}
                <select className={fieldClass} value={objectiveId} onChange={(event) => setObjectiveId(event.target.value)} disabled={!topicId}><option value="">{t("teacherAI.selectObjective")}</option>{(objectives.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
              </label>
              {objectiveId && objectiveAlignments.isPending && <p className="text-xs text-slate-500">{t("teacherAI.checking")}</p>}
              {objectiveId && !objectiveAlignments.isPending && !alignedObjectiveIds.has(objectiveId) && <p role="alert" className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">{t("teacherAI.notAligned")}</p>}
            </section>
            {format === "exam" && <section className="grid gap-3 rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 sm:grid-cols-3"><div className="sm:col-span-3"><h3 className="text-sm font-semibold text-slate-900">{t("teacherAI.examSettings")}</h3><p className="mt-1 text-xs text-slate-600">{t("teacherAI.examSettingsHelp")}</p></div><label className={labelClass}>{t("teacherAI.numberOfQuestions")}<input className={fieldClass} type="number" min={5} max={80} step={1} required value={questionCount} onChange={(event) => setQuestionCount(event.target.value)} /></label><label className={labelClass}>{t("teacherAI.totalMarks")}<input className={fieldClass} type="number" min={5} max={300} step={1} required value={totalMarks} onChange={(event) => setTotalMarks(event.target.value)} /></label><label className={labelClass}>{t("teacherAI.examTime")}<input className={fieldClass} type="number" min={10} max={240} step={1} required value={examDurationMinutes} onChange={(event) => setExamDurationMinutes(event.target.value)} /></label></section>}
            {format === "marking_feedback" && <section className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
              <div><h3 className="text-sm font-semibold text-slate-900">{t("teacherAI.markingFeedback")}</h3><p className="text-xs leading-5 text-slate-700">{t("teacherAI.markingPrivacy")}</p></div>
              <label className={labelClass}>{t("teacherAI.studentResponse")}<textarea className={fieldClass} value={studentResponse} onChange={(event) => { setStudentResponse(event.target.value); setMarkingSourceChanged(true); }} maxLength={6000} rows={6} placeholder={t("teacherAI.studentResponsePlaceholder")} required /></label>
              <label className={labelClass}>{t("teacherAI.markingCriteria")}<textarea className={fieldClass} value={markingCriteria} onChange={(event) => { setMarkingCriteria(event.target.value); setMarkingSourceChanged(true); }} maxLength={2000} rows={3} placeholder={t("teacherAI.markingCriteriaPlaceholder")} /></label>
              <label className={labelClass}>{t("teacherAI.maximumMarks")}<input className={fieldClass} type="number" min={1} max={100} step={1} value={maxMarks} onChange={(event) => setMaxMarks(event.target.value)} required /></label>
            </section>}
            <label className={labelClass}>{t("teacherAI.curriculumReferenceOptional")}
              <input className={fieldClass} value={curriculumReference} onChange={(event) => setCurriculumReference(event.target.value)} maxLength={500} placeholder={t("teacherAI.referencePlaceholder")} />
            </label>
            <label className={labelClass}>{t("teacherAI.lessonDuration")}
              <input className={fieldClass} type="number" min={5} max={240} step={1} value={durationMinutes} onChange={(event) => setDurationMinutes(event.target.value)} required />
            </label>
            <label className={labelClass}>{t("teacherAI.priorKnowledgeOptional")}
              <textarea className={fieldClass} value={priorKnowledge} onChange={(event) => setPriorKnowledge(event.target.value)} maxLength={1000} rows={2} placeholder={t("teacherAI.priorPlaceholder")} />
            </label>
            <label className={labelClass}>{t("teacherAI.materials")}
              <textarea className={fieldClass} value={availableMaterials} onChange={(event) => setAvailableMaterials(event.target.value)} maxLength={1000} rows={2} placeholder={t("teacherAI.materialsPlaceholder")} />
            </label>
            <label className={labelClass}>{t("teacherAI.support")}
              <textarea className={fieldClass} value={teacherNeeds} onChange={(event) => setTeacherNeeds(event.target.value)} maxLength={1000} rows={2} placeholder={t("teacherAI.supportPlaceholder")} />
            </label>
            <label className={labelClass}>{t("teacherAI.difficulty")}
              <select className={fieldClass} value={difficulty} onChange={(event) => setDifficulty(event.target.value as DraftRequest["difficulty"])}>
                <option value="beginner">{t("teacherAI.beginner")}</option><option value="developing">{t("teacherAI.developing")}</option><option value="on_level">{t("teacherAI.onLevel")}</option><option value="stretch">{t("teacherAI.stretch")}</option>
              </select>
            </label>
            {generate.isError && <div role="alert" className="flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"><AlertCircle size={18} className="mt-0.5 shrink-0" /><span>{generate.error.message}</span></div>}
            {generate.isError && currentUsage && <p className="text-xs text-slate-500" role="status">{t("teacherAI.aiUsage")} {currentUsage.usedLast24Hours} {t("teacherAI.of")} {currentUsage.dailyLimit} {t("teacherAI.used")} · {currentUsage.remainingRequests} {t("teacherAI.remaining")}{currentUsage.resetAt && <> · {t("teacherAI.resets")} {new Date(currentUsage.resetAt).toLocaleString()}</>}</p>}
            <button type="button" onClick={handleGenerate} disabled={
                generate.isPending || !organizationId || !subject.trim() || !gradeLevel.trim() || !topic.trim() || !objective.trim() ||
                !Number.isInteger(Number(durationMinutes)) || Number(durationMinutes) < 5 || Number(durationMinutes) > 240 ||
                (format === "exam" && (
                  !Number.isInteger(Number(questionCount)) || Number(questionCount) < 5 || Number(questionCount) > 80 ||
                  !Number.isInteger(Number(totalMarks)) || Number(totalMarks) < 5 || Number(totalMarks) > 300 ||
                  !Number.isInteger(Number(examDurationMinutes)) || Number(examDurationMinutes) < 10 || Number(examDurationMinutes) > 240
                )) ||
                (format === "marking_feedback" && (!studentResponse.trim() || !Number.isInteger(Number(maxMarks)) || Number(maxMarks) < 1 || Number(maxMarks) > 100))
              } className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-50">
              <Sparkles size={16} />{generate.isPending ? t("teacherAI.generating") : t("teacherAI.generate")}
            </button>
            <p className="text-xs leading-5 text-slate-500">{t("teacherAI.privacy")}</p>
          </div>
        </section>

        <section className="min-h-[28rem] rounded-2xl border border-slate-200 bg-white p-5 shadow-sm print:border-0 print:p-0 print:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-base font-bold text-slate-900">{t("teacherAI.generated")}</h2><p className="mt-1 text-xs text-slate-500">{t("teacherAI.notSaved")}</p></div>
            {generate.data && <div className="flex flex-wrap gap-2 print:hidden"><button type="button" disabled={!draftMatchesCurrentRequest} onClick={() => void copyDraft()} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"><Copy size={14} />{t("teacherAI.copy")}</button><button type="button" disabled={!draftMatchesCurrentRequest} onClick={downloadMarkdownPack} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"><Download size={14} />{t("teacherAI.markdown")}</button><button type="button" disabled={!draftMatchesCurrentRequest} onClick={downloadJsonPack} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"><FileJson size={14} />{t("teacherAI.json")}</button><button type="button" disabled={!draftMatchesCurrentRequest} onClick={downloadWordDocument} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50">{t("teacherAI.wordDocument")}</button><button type="button" disabled={!draftMatchesCurrentRequest} onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50">{t("teacherAI.printSavePdf")}</button></div>}
          </div>
          {copyMessage && <p role="status" className="mt-3 text-xs text-slate-600">{copyMessage}</p>}
          {generate.isPending ? <div className="mt-6 space-y-3" aria-label={t("teacherAI.generatingDraft")}><div className="h-4 w-3/4 animate-pulse rounded bg-slate-200" /><div className="h-4 w-full animate-pulse rounded bg-slate-200" /><div className="h-4 w-5/6 animate-pulse rounded bg-slate-200" /><div className="h-32 animate-pulse rounded-xl bg-slate-100" /></div>
            : generate.data ? <><div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950 print:hidden"><strong>{t("teacherAI.review")}</strong> {t("teacherAI.draftNotValidated")}</div>{generate.data.truncated && <div role="alert" className="mt-3 rounded-xl border border-orange-200 bg-orange-50 p-3 text-sm text-orange-950 print:hidden">{t("teacherAI.truncatedNotice")}</div>}{currentUsage && <p className="mt-3 text-xs text-slate-500" role="status">{t("teacherAI.aiUsage")} {currentUsage.usedLast24Hours} {t("teacherAI.of")} {currentUsage.dailyLimit} {t("teacherAI.used")} · {currentUsage.remainingRequests} {t("teacherAI.remaining")}{currentUsage.resetAt && <> · {t("teacherAI.resets")} {new Date(currentUsage.resetAt).toLocaleString()}</>}</p>}{!draftMatchesCurrentRequest && <p role="status" className="mt-3 text-sm text-amber-800">{t("teacherAI.draftOutOfDate")}</p>}<div className="mt-4 flex flex-wrap gap-2 print:hidden"><button type="button" onClick={() => saveDraft.mutate()} disabled={!draftMatchesCurrentRequest || saveDraft.isPending || !organizationId || !curriculumId || !gradeLevelId || !subjectId || !skillId || !topicId || !objectiveId || objectiveAlignments.isPending || objectiveAlignments.isError || !alignedObjectiveIds.has(objectiveId)} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">{saveDraft.isPending ? t("teacherAI.saving") : t("teacherAI.save")}</button><a href="/teacher/content" className="inline-flex items-center rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">{t("teacherAI.openLibrary")}</a></div>{saveDraft.isError && <p role="alert" className="mt-3 text-sm text-red-700">{saveDraft.error.message}</p>}{saveDraft.data && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{t("teacherAI.savedDraftPrefix")}{saveDraft.data.title}{t("teacherAI.savedDraftSuffix")} <a className="font-semibold underline" href={`/teacher/content/${saveDraft.data.id}`}>{t("teacherAI.openDraft")}</a></p>}<pre className="mt-4 whitespace-pre-wrap break-words font-sans text-sm leading-6 text-slate-800 print:mt-0 print:text-black">{cleanTeacherAiDraft(generate.data.draft)}</pre></>
            : <div className="mt-8 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center"><Sparkles size={24} className="mx-auto text-slate-400" /><p className="mt-3 text-sm font-semibold text-slate-700">{t("teacherAI.draftHere")}</p><p className="mt-1 text-sm text-slate-500">{t("teacherAI.enterObjective")}</p></div>}
        </section>
      </div>
    </div>
  );
}
