import { useCallback, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowLeft, BookOpen, CheckCircle2 } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { useTranslation } from "@/core/i18n/useTranslation";
import { supabase } from "@/core/infrastructure/supabase/client";
import { learningAssignmentsService } from "@/features/learning-assignments";
import { learningActivityService } from "@/features/learning-activity";
import { learningContentService } from "@/features/learning-content";
import { getStudentVisibleContentSections } from "@/features/learning-content/utils/student-content-sections";
import CodeActivityWorkspace from "../components/CodeActivityWorkspace";

const ALLOWED_PROJECT_FILE_TYPES = new Set([
  "application/pdf", "image/png", "image/jpeg", "image/webp", "text/plain", "application/zip",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

const PROJECT_FILE_MIME_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  txt: "text/plain",
  zip: "application/zip",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

function isOwnedProjectEvidencePath(path: string, organizationId: string, assignmentId: string, contentItemId: string, studentUserId: string) {
  const prefix = `${organizationId}/${assignmentId}/${contentItemId}/${studentUserId}/`;
  if (!path.startsWith(prefix)) return false;
  const filename = path.slice(prefix.length);
  return Boolean(filename) && !filename.includes("/") && !filename.includes(String.fromCharCode(92)) && filename !== "." && filename !== "..";
}

function getProjectEvidenceMimeType(file: File): string | null {
  const browserMimeType = file.type.trim().toLocaleLowerCase();
  if (browserMimeType) return ALLOWED_PROJECT_FILE_TYPES.has(browserMimeType) ? browserMimeType : null;
  const extension = file.name.split(".").pop()?.toLocaleLowerCase() ?? "";
  const fallbackMimeType = PROJECT_FILE_MIME_BY_EXTENSION[extension];
  return fallbackMimeType && ALLOWED_PROJECT_FILE_TYPES.has(fallbackMimeType) ? fallbackMimeType : null;
}

function isValidHttpsUrl(value: string) {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "https:" && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function mutationErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string") return message;
  }
  return fallback;
}

export default function LearningContentRuntimePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { assignmentId, contentId } = useParams();
  const id = assignmentId ?? "";
  const content = contentId ?? "";
  const queryClient = useQueryClient();
  const [responseText, setResponseText] = useState("");
  const [codeDraft, setCodeDraft] = useState("");
  const [codeRunOutput, setCodeRunOutput] = useState("");
  const [codeRunSucceeded, setCodeRunSucceeded] = useState(false);
  const [projectUrl, setProjectUrl] = useState("");
  const [projectReflection, setProjectReflection] = useState("");
  const [projectFiles, setProjectFiles] = useState<File[]>([]);
  const [projectAttachments, setProjectAttachments] = useState<Array<{ path: string; name: string; size: number; type: string }>>([]);
  const [projectFileError, setProjectFileError] = useState("");
  const [projectCleanupPaths, setProjectCleanupPaths] = useState<string[]>([]);
  const [fillInAnswerDrafts, setFillInAnswerDrafts] = useState<Record<string, string[]>>({});

  useEffect(() => {
    if (!user?.id || !id || !content) return;
    let active = true;
    void (async () => {
      try {
        await learningAssignmentsService.startForStudent(id, user.id);
        const session = await learningActivityService.startForStudent(user.id, "assignment", id);
        if (!active) return;
        await learningActivityService.logEvent({
          tenantId: session.tenantId,
          organizationId: session.organizationId,
          studentUserId: user.id,
          sessionId: session.id,
          activityType: "content_started",
          contentItemId: content,
          assignmentId: id,
        });
        await queryClient.invalidateQueries({ queryKey: ["learning", "assignment", id, user.id] });
        await queryClient.invalidateQueries({ queryKey: ["learning", "progress", user.id] });
      } catch {
        // Content loading and completion surface actionable errors; starting activity is best-effort.
      }
    })();
    return () => { active = false; };
  }, [content, id, queryClient, user?.id]);

  const query = useQuery({
    queryKey: ["learning", "assignment-content", id, content, user?.id],
    queryFn: async () => {
      const result = await learningAssignmentsService.getStudentAssignment(id, user!.id);
      const item = result.items.find((candidate) => candidate.contentItemId === content);
      if (!item) throw new Error(t("studentContentRuntime.notPartOfAssignment"));
      if (item.itemType !== "content") throw new Error(t("studentContentRuntime.notLearningContent"));

      const contentItems = await learningContentService.listContent(result.assignment.organizationId ?? undefined);
      const currentContent = contentItems.find((candidate) => candidate.id === content);
      if (!currentContent || currentContent.status !== "published") {
        throw new Error(t("studentContentRuntime.notAvailable"));
      }

      const versions = await learningContentService.listContentVersions(content);
      const publishedVersion = versions.find((version) => version.status === "published");
      if (!publishedVersion) throw new Error(t("studentContentRuntime.noPublishedVersion"));

      return {
        assignment: result.assignment,
        progress: result.progress,
        item,
        content: currentContent,
        version: publishedVersion,
        sections: getStudentVisibleContentSections(publishedVersion.body),
      };
    },
    enabled: Boolean(id && content && user?.id),
  });

  const responseQuery = useQuery({
    queryKey: ["learning", "content-response", id, content, user?.id],
    queryFn: () => learningContentService.getStudentResponse(id, content, user!.id),
    enabled: Boolean(id && content && user?.id),
  });

  useEffect(() => {
    const structuredSection = query.data?.sections.find((section) => section.type === "code_activity" || section.type === "project_activity");
    if (!structuredSection) return;
    if (structuredSection.type === "code_activity") {
      let savedCode = structuredSection.starterCode;
      if (responseQuery.data?.responseText) {
        try {
          const saved = JSON.parse(responseQuery.data.responseText) as { code?: unknown; output?: unknown };
          if (typeof saved.code === "string") savedCode = saved.code;
          // eslint-disable-next-line react-hooks/set-state-in-effect -- Restore the saved code-run result when the async student response loads.
          if (typeof saved.output === "string") setCodeRunOutput(saved.output);
        } catch {
          // Older free-text responses are not treated as executable code.
        }
      }
      setCodeDraft(savedCode);
      setCodeRunSucceeded(false);
    } else {
      try {
        const saved = JSON.parse(responseQuery.data?.responseText ?? "{}") as { url?: unknown; reflection?: unknown; attachments?: unknown };
        setProjectUrl(typeof saved.url === "string" ? saved.url : "");
        setProjectReflection(typeof saved.reflection === "string" ? saved.reflection : "");
        const attachments = Array.isArray(saved.attachments) && saved.attachments.length <= 3
          ? saved.attachments.flatMap((item) => {
            if (!item || typeof item !== "object") return [];
            const file = item as Record<string, unknown>;
            if (
              typeof file.path !== "string" ||
              typeof file.name !== "string" ||
              !file.name.trim() ||
              file.name.length > 255 ||
              typeof file.size !== "number" ||
              !Number.isFinite(file.size) ||
              file.size <= 0 ||
              file.size > 15 * 1024 * 1024 ||
              typeof file.type !== "string" ||
              !ALLOWED_PROJECT_FILE_TYPES.has(file.type) ||
              !query.data ||
              !user?.id ||
              !isOwnedProjectEvidencePath(file.path, query.data.assignment.organizationId, id, content, user.id)
            ) return [];
            return [{ path: file.path, name: file.name, size: file.size, type: file.type }];
          })
          : [];
        setProjectAttachments(attachments);
      } catch {
        setProjectUrl("");
        setProjectReflection("");
      }
    }
  }, [content, id, query.data, responseQuery.data, user?.id]);

  const fillInDraftKey = `${id}:${content}`;
  const savedFillInAnswers = useMemo(() => {
    if (!responseQuery.data || !query.data) return [];
    const template = query.data.sections.map((section) => section.body).join("\n\n");
    const parts = template.split(/(?:\\?_){3,}/g);
    if (parts.length < 2) return [];
    const escapedParts = parts.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const matcher = new RegExp("^" + escapedParts.join("([\\s\\S]*?)") + "$");
    const match = responseQuery.data.responseText.match(matcher);
    return match ? match.slice(1) : [];
  }, [query.data, responseQuery.data]);
  const fillInAnswers = fillInAnswerDrafts[fillInDraftKey] ?? savedFillInAnswers;

  const responseMutation = useMutation({
    mutationFn: async (status: "draft" | "submitted") => {
      if (!user?.id || !query.data) throw new Error(t("studentContentRuntime.signInRequired"));
      // Fill-in activities keep their answers in the individual blank controls.
      // Build the persisted response from those controls instead of relying on the
      // separate free-text state, which is intentionally unused for fill-in lessons.
      let text = isCodingActivity
        ? JSON.stringify({ kind: "code_submission", language: "javascript", code: codeDraft.trim(), output: codeRunOutput })
        : isProjectActivity
          ? JSON.stringify({ kind: "project_submission", url: projectUrl.trim(), reflection: projectReflection.trim(), attachments: projectAttachments })
          : isFillInActivity ? buildFillInResponse(fillInAnswers).trim() : responseText.trim();
      if (isCodingActivity && (!codeDraft.trim() || !codeRunSucceeded)) {
        throw new Error(t("studentContentRuntime.runCodeFirst"));
      }
      if (isProjectActivity && (!isValidHttpsUrl(projectUrl) || !projectReflection.trim())) {
        throw new Error(t("studentContentRuntime.validProjectDetails"));
      }
      if (!text || (isFillInActivity && !fillInComplete)) {
        throw new Error(isFillInActivity ? "Complete every blank before saving." : "Write your response before saving.");
      }
      const uploadedPaths: string[] = [];
      try {
        const attachments = [...projectAttachments];
        if (isProjectActivity && projectFiles.length) {
          if (attachments.length + projectFiles.length > 3) throw new Error(t("studentContentRuntime.maxFiles"));
          for (const file of projectFiles) {
            const contentType = getProjectEvidenceMimeType(file);
            if (file.size > 15 * 1024 * 1024 || !contentType) {
              throw new Error(t("studentContentRuntime.fileRequirements"));
            }
            const safeName = file.name.replace(/[^A-Za-z0-9._-]/g, "_").slice(-100) || "project-evidence";
            const objectPath = `${query.data.assignment.organizationId}/${id}/${content}/${user.id}/${crypto.randomUUID()}-${safeName}`;
            const { error } = await supabase.storage.from("learning-project-submissions").upload(objectPath, file, { contentType, upsert: false });
            if (error) throw error;
            uploadedPaths.push(objectPath);
            attachments.push({ path: objectPath, name: file.name, size: file.size, type: contentType });
          }
          text = JSON.stringify({ kind: "project_submission", url: projectUrl.trim(), reflection: projectReflection.trim(), attachments });
        }
        const saved = await learningContentService.saveStudentResponse({
          organizationId: query.data.assignment.organizationId, assignmentId: id, contentItemId: content,
          contentVersionId: query.data.version.id, studentUserId: user.id, responseText: text, status,
        });
        // Persist the revised draft first; only then remove objects no longer referenced.
        // Submitted responses are immutable and never enter this cleanup path.
        if (isProjectActivity && status === "draft" && responseQuery.data?.responseText) {
          try {
            const previous = JSON.parse(responseQuery.data.responseText) as { attachments?: unknown };
            const previousPaths = Array.isArray(previous.attachments)
              ? previous.attachments.flatMap((item) => item && typeof item === "object" && "path" in item && typeof item.path === "string" ? [item.path] : [])
              : [];
            const retainedPaths = new Set(attachments.map((file) => file.path));
            const obsoletePaths = previousPaths.filter((path) => isOwnedProjectEvidencePath(path, query.data.assignment.organizationId, id, content, user.id) && !retainedPaths.has(path));
            if (obsoletePaths.length) {
              const { error: cleanupError } = await supabase.storage.from("learning-project-submissions").remove(obsoletePaths);
              if (cleanupError) setProjectCleanupPaths(obsoletePaths);
              else setProjectCleanupPaths([]);
            }
          } catch {
            // Saving the draft succeeded; cleanup can be retried separately.
          }
        }
        setProjectFiles([]);
        return saved;
      } catch (error) {
        if (uploadedPaths.length) {
          await supabase.storage.from("learning-project-submissions").remove(uploadedPaths).catch(() => undefined);
        }
        throw error;
      }
    },
    onSuccess: async (saved) => {
      // Refresh the response immediately after the database save. Completion is a
      // separate progress operation and must never make a successful submission
      // look like a failed response save.
      try {
        await responseQuery.refetch();
      } catch {
        // The response was saved; a refetch failure must not report the save as failed.
      }

      if (saved.status === "submitted") {
        void queryClient.invalidateQueries({ queryKey: ["learning", "assignment", id, user?.id] });
        void queryClient.invalidateQueries({ queryKey: ["learning", "progress", user?.id] });
        const item = query.data?.item;
        if (item?.required) {
          try {
            await learningAssignmentsService.completeContentForStudent(id, content, user!.id);
          } catch (error) {
            // Submission has already succeeded. Keep it confirmed rather than
            // incorrectly showing "Could not save your response" for a progress error.
            console.error("Student response was submitted, but assignment progress could not be updated.", error);
          }
          void queryClient.invalidateQueries({ queryKey: ["learning", "assignment", id, user?.id] });
          void queryClient.invalidateQueries({ queryKey: ["learning", "progress", user?.id] });
        }
      }
    },
  });
  const handleCodeRunResult = useCallback((result: { output: string; success: boolean }) => {
    setCodeRunOutput(result.output);
    setCodeRunSucceeded(result.success);
  }, []);

  const completeMutation = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error(t("studentContentRuntime.signInRequired"));
      const wasCompleted = query.data?.progress?.status === "completed";
      const progress = await learningAssignmentsService.completeContentForStudent(id, content, user.id);

      if (!wasCompleted && progress.status === "completed") {
        try {
          const session = await learningActivityService.startForStudent(user.id, "assignment", id);
          await learningActivityService.logEvent({
            tenantId: session.tenantId,
            organizationId: session.organizationId,
            studentUserId: user.id,
            sessionId: session.id,
            activityType: "assignment_completed",
            assignmentId: id,
          });
        } catch {
          // Completion is persisted; assignment activity telemetry is best-effort.
        }
      }

      return progress;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["learning", "assignment", id, user?.id] });
      await queryClient.invalidateQueries({ queryKey: ["learning", "student-overview", user?.id] });
      await queryClient.invalidateQueries({ queryKey: ["learning", "progress", user?.id] });
    },
  });

  if (!user) {
    return <div className="rounded-2xl border border-slate-200 bg-white p-6">{t("studentContentRuntime.signIn")}</div>;
  }

  if (query.isPending) {
    return <div className="space-y-4"><div className="h-10 w-64 animate-pulse rounded-xl bg-slate-200" /><div className="h-72 animate-pulse rounded-2xl bg-slate-200" /></div>;
  }

  if (query.isError) {
    return (
      <div className="space-y-4">
        <Link to={`/learning/assignments/${id}`} className="inline-flex items-center gap-2 text-sm font-medium text-slate-600">
          <ArrowLeft size={16} />{t("studentContentRuntime.backToAssignment")}
        </Link>
        <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800">
          <AlertCircle size={20} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">{t("studentContentRuntime.loadError")}</p>
            <p className="mt-1 text-sm">{query.error instanceof Error ? query.error.message : t("studentContentRuntime.accountUnavailable")}</p>
          </div>
        </div>
      </div>
    );
  }

  const { assignment, content: currentContent, version, sections } = query.data;
  const isCodingActivity = sections.some((section) => section.type === "code_activity");
  const isProjectActivity = sections.some((section) => section.type === "project_activity");
  const projectSubmissionValid = isValidHttpsUrl(projectUrl) && Boolean(projectReflection.trim());
  const fillInPattern = /(?:\\?_){3,}/g;
  const isFillInActivity = !isCodingActivity && !isProjectActivity && sections.some((section) => fillInPattern.test(section.body));
  fillInPattern.lastIndex = 0;
  const buildFillInResponse = (answers: string[]) => {
    let answerIndex = 0;
    return sections.map((section) => section.body.replace(/(?:\\?_){3,}/g, () => answers[answerIndex++]?.trim() || "____")).join("\n\n");
  };
  const fillInBlankCount = sections.reduce((count, section) => count + (section.body.match(/(?:\\?_){3,}/g)?.length ?? 0), 0);
  const fillInComplete = fillInBlankCount > 0 && Array.from({ length: fillInBlankCount }, (_, index) => fillInAnswers[index]?.trim()).every(Boolean);
  let renderedBlankIndex = 0;

  return (
    <div className="space-y-6">

      <Link to={`/learning/assignments/${id}`} className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900">
        <ArrowLeft size={16} />{t("studentContentRuntime.backToAssignment")}
      </Link>

      <section className="rounded-2xl bg-slate-900 p-6 text-white sm:p-8">
        <div className="flex items-start gap-4">
          <span className="rounded-xl bg-white/10 p-3"><BookOpen size={22} /></span>
          <div>
            <p className="text-sm text-slate-300">{t("studentContentRuntime.learningContent")}</p>
            <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{currentContent.title}</h1>
            <p className="mt-2 text-sm text-slate-300">{currentContent.code} · {currentContent.contentType}</p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t("studentContentRuntime.assignment")}</p>
            <p className="mt-1 font-medium text-slate-900">{assignment.title}</p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">
            <CheckCircle2 size={14} />{t("studentContentRuntime.publishedContent")}
          </span>
        </div>

        <div className="mt-6 space-y-6">
          {sections.length ? sections.map((section, index) => (
            <article key={`${version.id}-${index}`} className="space-y-2">
              {section.title && <h2 className="text-lg font-semibold text-slate-900">{section.title}</h2>}
              {section.type === "code_activity" ? (
                <CodeActivityWorkspace
                  instructions={section.instructions || section.body}
                  starterCode={section.starterCode}
                  value={codeDraft}
                  initialOutput={codeRunOutput}
                  disabled={responseQuery.data?.status === "submitted" || responseMutation.isPending}
                  onChange={(nextCode) => { setCodeDraft(nextCode); setCodeRunOutput(""); setCodeRunSucceeded(false); }}
                  onRunResult={handleCodeRunResult}
                />
              ) : section.type === "project_activity" ? (
                <div className="space-y-3">
                  <p className="whitespace-pre-wrap text-sm leading-7 text-slate-700">{section.instructions}</p>
                  {section.requirements && <div className="rounded-xl bg-blue-50 p-4"><p className="text-xs font-semibold uppercase tracking-wide text-blue-800">{t("studentContentRuntime.submissionRequirements")}</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-blue-900">{section.requirements}</p></div>}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-sm font-medium text-slate-700 sm:col-span-2">{t("studentContentRuntime.projectLink")}
                      <input type="url" inputMode="url" value={projectUrl} onChange={(event) => setProjectUrl(event.target.value)} disabled={responseQuery.data?.status === "submitted" || responseMutation.isPending} placeholder="https://..." className="input mt-1 w-full" />
                    </label>
                    <label className="block text-sm font-medium text-slate-700 sm:col-span-2">{t("studentContentRuntime.explainProject")}
                      <textarea value={projectReflection} onChange={(event) => setProjectReflection(event.target.value)} maxLength={4000} rows={4} disabled={responseQuery.data?.status === "submitted" || responseMutation.isPending} className="input mt-1 w-full resize-y" placeholder={t("studentContentRuntime.projectReflectionPlaceholder")} />
                    </label>
                    <label className="block text-sm font-medium text-slate-700 sm:col-span-2">{t("studentContentRuntime.attachEvidence")}
                      <input type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.zip,.docx,.pptx,.xlsx" disabled={responseQuery.data?.status === "submitted" || responseMutation.isPending} onChange={(event) => {
                        const selected = Array.from(event.target.files ?? []);
                        setProjectFileError("");
                        if (projectAttachments.length + projectFiles.length + selected.length > 3) { setProjectFileError(t("studentContentRuntime.maxFiles")); event.target.value = ""; return; }
                        const invalid = selected.find((file) => file.size > 15 * 1024 * 1024 || !getProjectEvidenceMimeType(file));
                        if (invalid) { setProjectFileError(t("studentContentRuntime.fileRequirements")); event.target.value = ""; return; }
                        setProjectFiles((current) => [...current, ...selected]);
                      }} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-semibold" />
                    </label>
                    {projectFileError && <p role="alert" className="text-xs text-red-700 sm:col-span-2">{projectFileError}</p>}
                    {(projectAttachments.length > 0 || projectFiles.length > 0) && <div className="space-y-1 text-xs text-slate-600 sm:col-span-2">
                      {projectAttachments.map((file) => <div key={file.path} className="flex items-center justify-between gap-3"><p className="min-w-0 truncate">{t("studentContentRuntime.savedDraft")}: {file.name}</p><button type="button" disabled={responseQuery.data?.status === "submitted" || responseMutation.isPending} onClick={() => setProjectAttachments((current) => current.filter((attachment) => attachment.path !== file.path))} className="shrink-0 font-semibold text-red-700 underline disabled:opacity-40">{t("studentContentRuntime.remove")}</button></div>)}
                      {projectFiles.map((file, fileIndex) => <div key={`${file.name}-${fileIndex}`} className="flex items-center justify-between gap-3"><p className="min-w-0 truncate">{t("studentContentRuntime.readyToUpload")}: {file.name} ({(file.size / 1024 / 1024).toFixed(1)} MB)</p><button type="button" disabled={responseMutation.isPending} onClick={() => setProjectFiles((current) => current.filter((_, index) => index !== fileIndex))} className="shrink-0 font-semibold text-red-700 underline disabled:opacity-40">{t("studentContentRuntime.remove")}</button></div>)}
                    </div>}
                  </div>
                </div>
              ) : (
                <div className="whitespace-pre-wrap text-base leading-8 text-slate-700">
                  {isFillInActivity ? section.body.split(/((?:\\?_){3,})/g).map((part, partIndex) => {
                    if (!/(?:\\?_){3,}/.test(part)) return <span key={`${index}-text-${partIndex}`}>{part}</span>;
                    const answerIndex = renderedBlankIndex++;
                    return <input key={`${index}-blank-${answerIndex}`} aria-label={`${t("studentContentRuntime.answerBlank")} ${answerIndex + 1}`} value={fillInAnswers[answerIndex] ?? ""} disabled={responseQuery.data?.status === "submitted" || responseMutation.isPending} onChange={(event) => {
                      const nextAnswers = [...fillInAnswers];
                      nextAnswers[answerIndex] = event.target.value;
                      setFillInAnswerDrafts((current) => ({ ...current, [fillInDraftKey]: nextAnswers }));
                      setResponseText(buildFillInResponse(nextAnswers));
                    }} className="mx-1 inline-block min-w-28 max-w-full rounded-md border border-slate-400 bg-white px-2 py-1 text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-200" placeholder={`${t("studentContentRuntime.blank")} ${answerIndex + 1}`} />
                  }) : section.body}
                </div>
              )}
            </article>
          )) : (
            <p className="text-sm text-slate-500">{t("studentContentRuntime.emptyContent")}</p>
          )}
        </div>
      </section>

      {currentContent.contentType === "writing" || isFillInActivity || isCodingActivity || isProjectActivity ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-slate-900">{isCodingActivity ? t("studentContentRuntime.submitCode") : isProjectActivity ? t("studentContentRuntime.submitProject") : isFillInActivity ? t("studentContentRuntime.submitCompletedActivity") : t("studentContentRuntime.yourResponse")}</h2>
          <p className="mt-1 text-sm text-slate-500">{isCodingActivity ? t("studentContentRuntime.codeSubmissionHelp") : isProjectActivity ? t("studentContentRuntime.projectSubmissionHelp") : isFillInActivity ? t("studentContentRuntime.fillInHelp") : t("studentContentRuntime.responseHelp")}</p>
          {!isFillInActivity && !isCodingActivity && !isProjectActivity && <textarea value={responseText} onChange={e => setResponseText(e.target.value)} disabled={responseQuery.data?.status === "submitted" || responseMutation.isPending} className="input mt-4 min-h-40 w-full resize-y" placeholder={t("studentContentRuntime.answerPlaceholder")} />}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {responseQuery.data?.status === "submitted" ? <span className="text-sm font-medium text-emerald-700">{t("studentContentRuntime.responseSubmitted")}</span> : <>
              <button type="button" disabled={(isCodingActivity ? !codeDraft.trim() || !codeRunSucceeded : isProjectActivity ? !projectSubmissionValid || Boolean(projectFileError) : isFillInActivity ? !fillInComplete : !responseText.trim()) || responseMutation.isPending} onClick={() => responseMutation.mutate("draft")} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold disabled:opacity-50">{t("studentContentRuntime.saveDraft")}</button>
              <button type="button" disabled={(isCodingActivity ? !codeDraft.trim() || !codeRunSucceeded : isFillInActivity ? !fillInComplete : !responseText.trim()) || responseMutation.isPending} onClick={() => responseMutation.mutate("submitted")} className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{responseMutation.isPending ? t("studentContentRuntime.submitting") : t("studentContentRuntime.submitResponse")}</button>
            </>}
          </div>
          {responseMutation.isError && <p className="mt-3 text-sm text-red-600">{mutationErrorMessage(responseMutation.error, t("studentContentRuntime.saveError"))}</p>}
          {projectCleanupPaths.length > 0 && <div role="status" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><p>{t("studentContentRuntime.cleanupWarning")} ({projectCleanupPaths.length})</p><button type="button" className="mt-2 font-semibold underline" onClick={async () => { const safePaths = projectCleanupPaths.filter((path) => isOwnedProjectEvidencePath(path, query.data.assignment.organizationId, id, content, user.id)); if (!safePaths.length) { setProjectCleanupPaths([]); return; } const { error } = await supabase.storage.from("learning-project-submissions").remove(safePaths); if (!error) setProjectCleanupPaths([]); }}>{t("studentContentRuntime.retryCleanup")}</button></div>}
        </section>
      ) : (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-lg font-semibold text-slate-900">{t("studentContentRuntime.completeActivity")}</h2><p className="mt-1 text-sm text-slate-500">{t("studentContentRuntime.completeActivityHelp")}</p></div><button type="button" disabled={completeMutation.isPending} onClick={() => completeMutation.mutate()} className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"><CheckCircle2 size={17} />{completeMutation.isPending ? t("studentContentRuntime.saving") : t("studentContentRuntime.markComplete")}</button></div>
          {completeMutation.isSuccess && <p className="mt-3 text-sm font-medium text-emerald-700">{t("studentContentRuntime.activityCompleted")}</p>}
          {completeMutation.isError && <p className="mt-3 text-sm text-red-600">{completeMutation.error instanceof Error ? completeMutation.error.message : t("studentContentRuntime.completeError")}</p>}
        </section>
      )}
      {responseQuery.data?.status === "submitted" && (
        <section aria-labelledby="student-result-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 id="student-result-heading" className="text-lg font-semibold text-slate-900">{t("studentContentRuntime.yourResult")}</h2>
          {responseQuery.data.score !== null && responseQuery.data.maxScore !== null ? (
            <div className="mt-3">
              <p className="text-2xl font-bold text-slate-900">
                {responseQuery.data.score} / {responseQuery.data.maxScore}
                <span className="ml-2 text-base font-semibold text-slate-600">
                  ({responseQuery.data.maxScore > 0 ? ((responseQuery.data.score / responseQuery.data.maxScore) * 100).toFixed(2) : "0.00"}%)
                </span>
              </p>
              <p className="mt-1 text-sm text-emerald-700">{t("studentContentRuntime.gradedByTeacher")}</p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-slate-600">{t("studentContentRuntime.awaitingGrading")}</p>
          )}
          {responseQuery.data.teacherFeedback?.trim() && (
            <div className="mt-4 rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t("studentContentRuntime.teacherFeedback")}</p>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-800">{responseQuery.data.teacherFeedback}</p>
            </div>
          )}
        </section>
      )}

      <div className="flex flex-wrap gap-3">
        <Link to={`/learning/assignments/${id}`} className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800">
          <ArrowLeft size={17} />{t("studentContentRuntime.returnToAssignment")}
        </Link>
      </div>
    </div>
  );
}