import { useMemo, useState, type ChangeEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Upload, Files } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/core/auth";
import {
  learningContentService,
  parseTeacherPackMarkdown,
  platformCurriculumService,
  type LearningPackImportLesson,
  type ParsedTeacherPackLesson,
} from "@/features/learning-content";

const CHUNK_SIZE = 40;
type Pack = { name: string; lessons: ParsedTeacherPackLesson[] };
type PreparedChunk = { subjectId: string; subjectName: string; lessons: LearningPackImportLesson[]; chunkIndex: number };

export default function PlatformCurriculumBatchImportPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [curriculumId, setCurriculumId] = useState("");
  const [packs, setPacks] = useState<Pack[]>([]);
  const [fileError, setFileError] = useState("");
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState({ lessons: 0, questions: 0, chunks: 0 });
  const [message, setMessage] = useState("");

  const access = useQuery({
    queryKey: ["learning", "platform-curriculum-admin", user?.id],
    queryFn: () => platformCurriculumService.isAdministrator(),
    enabled: Boolean(user?.id),
    retry: false,
  });
  const curricula = useQuery({
    queryKey: ["learning", "curricula"],
    queryFn: () => learningContentService.listCurricula(),
    enabled: access.data === true,
  });
  const activeCurriculumId = curriculumId || curricula.data?.[0]?.id || "";
  const grades = useQuery({
    queryKey: ["learning", "grade-levels", activeCurriculumId],
    queryFn: () => learningContentService.listGradeLevels(activeCurriculumId),
    enabled: Boolean(activeCurriculumId),
  });
  const subjects = useQuery({
    queryKey: ["learning", "subjects", activeCurriculumId],
    queryFn: () => learningContentService.listSubjects(activeCurriculumId),
    enabled: Boolean(activeCurriculumId),
  });
  const subjectCatalogues = useQuery({
    queryKey: ["learning", "platform-import", "all-subject-objectives", activeCurriculumId, subjects.data?.map((s) => s.id).join(",")],
    enabled: Boolean(activeCurriculumId && subjects.data?.length),
    queryFn: async () => Promise.all((subjects.data ?? []).map(async (subject) => {
      const skills = await learningContentService.listSkills(subject.id);
      const topics = (await Promise.all(skills.map((skill) => learningContentService.listTopics(skill.id)))).flat();
      const objectives = (await Promise.all(topics.map((topic) => learningContentService.listObjectives(topic.id)))).flat();
      return { subjectId: subject.id, subjectName: subject.name, objectives };
    })),
  });
  const alignments = useQuery({
    queryKey: ["learning", "platform-import", "alignments", activeCurriculumId],
    queryFn: () => learningContentService.listAlignments(undefined, activeCurriculumId),
    enabled: Boolean(activeCurriculumId),
  });

  const prepared = useMemo(() => {
    const errors: string[] = [];
    const chunks: PreparedChunk[] = [];
    const seenCodes = new Set<string>();
    const catalogue = subjectCatalogues.data ?? [];
    const gradeRows = grades.data ?? [];
    const mappings = alignments.data ?? [];

    for (const pack of packs) {
      const bySubject = new Map<string, { name: string; rows: LearningPackImportLesson[] }>();
      for (const lesson of pack.lessons) {
        const code = lesson.objectiveCode?.trim().toUpperCase();
        if (!code) {
          errors.push(`${pack.name}, lesson ${lesson.number}: missing official objective code.`);
          continue;
        }
        const matches = catalogue.flatMap((entry) => {
          const found = entry.objectives.filter((objective) => objective.code.toUpperCase() === code);
          return found.map((objective) => ({ ...entry, objective }));
        });
        if (matches.length !== 1) {
          errors.push(`${pack.name}, lesson ${lesson.number}: objective ${code} matched ${matches.length} subject objectives; no mapping was guessed.`);
          continue;
        }
        const match = matches[0];
        const shared = /(?:^|[-_])M46(?:[-_]|$)/i.test(code);
        const gradeCode = code.match(/(?:^|[-_])([PM][1-6])(?:[-_]|$)/i)?.[1]?.toUpperCase();
        const targetGrade = shared
          ? gradeRows.find((grade) => grade.code.toUpperCase() === "M4")
          : gradeCode
            ? gradeRows.find((grade) => grade.code.toUpperCase() === gradeCode)
            : undefined;
        if (!targetGrade) {
          errors.push(`${pack.name}, lesson ${lesson.number}: grade could not be resolved from objective ${code}.`);
          continue;
        }
        const targetGrades = shared
          ? ["M4", "M5", "M6"].map((gradeCodeValue) => gradeRows.find((grade) => grade.code.toUpperCase() === gradeCodeValue))
          : [targetGrade];
        const aligned = targetGrades.every((grade) => grade && mappings.some((row) =>
          row.objectiveId === match.objective.id &&
          row.curriculumId === activeCurriculumId &&
          row.gradeLevelId === grade.id
        ));
        if (!aligned) {
          errors.push(`${pack.name}, lesson ${lesson.number}: objective ${code} is not aligned to every required grade.`);
          continue;
        }
        const uniqueCode = `EP-${code}-LESSON`.replace(/[^A-Z0-9]+/gi, "-").replace(/^-|-$/g, "").toUpperCase();
        if (seenCodes.has(uniqueCode)) {
          errors.push(`${pack.name}, lesson ${lesson.number}: duplicate objective ${code} appears across selected packs.`);
          continue;
        }
        seenCodes.add(uniqueCode);
        const row: LearningPackImportLesson = {
          objectiveId: match.objective.id,
          objectiveCode: match.objective.code,
          gradeLevelId: targetGrade.id,
          title: lesson.title,
          learningOutcome: lesson.learningOutcome,
          activity: lesson.activity,
          teacherGuidance: lesson.packGuidance,
          questions: lesson.questions.flatMap((question) => targetGrades.map((grade) => ({
            code: `EP-${code}-${shared ? `${grade!.code}-` : ""}Q${String(question.number).padStart(2, "0")}`,
            gradeLevelId: grade!.id,
            prompt: question.prompt,
            expectedAnswer: question.expectedAnswer,
          }))),
        };
        const group = bySubject.get(match.subjectId) ?? { name: match.subjectName, rows: [] };
        group.rows.push(row);
        bySubject.set(match.subjectId, group);
      }
      for (const [subjectId, group] of bySubject) {
        for (let offset = 0; offset < group.rows.length; offset += CHUNK_SIZE) {
          chunks.push({
            subjectId,
            subjectName: group.name,
            lessons: group.rows.slice(offset, offset + CHUNK_SIZE),
            chunkIndex: Math.floor(offset / CHUNK_SIZE),
          });
        }
      }
    }
    return { chunks, errors };
  }, [packs, subjectCatalogues.data, grades.data, alignments.data, activeCurriculumId]);

  async function onFilesChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    setPacks([]);
    setFileError("");
    setMessage("");
    setProgress({ lessons: 0, questions: 0, chunks: 0 });
    if (!files.length) return;
    const markdownFiles = files.filter((file) => file.name.toLowerCase().endsWith(".md"));
    if (markdownFiles.length !== files.length) {
      setFileError("Every selected file must be a Markdown (.md) teacher pack.");
      return;
    }
    const names = markdownFiles.map((file) => file.name.toLowerCase());
    if (new Set(names).size !== names.length) {
      setFileError("Selected files must have unique filenames so resumable import keys cannot collide.");
      return;
    }
    try {
      const parsed = await Promise.all(markdownFiles.map(async (file) => ({
        name: file.name,
        lessons: parseTeacherPackMarkdown(await file.text()),
      })));
      if (parsed.some((pack) => pack.lessons.length === 0)) {
        setFileError("At least one selected pack contains no lesson sections.");
        return;
      }
      setPacks(parsed);
    } catch (error) {
      setFileError(error instanceof Error ? error.message : "One or more teacher packs could not be read.");
    }
  }

  async function importBatch() {
    if (!ready || importing) return;
    setImporting(true);
    setMessage("");
    let savedLessons = 0;
    let savedQuestions = 0;
    let savedChunks = 0;
    try {
      for (const chunk of prepared.chunks) {
        const pack = packs.find((candidate) => {
          const hasObjective = candidate.lessons.some((lesson) => {
            const code = lesson.objectiveCode?.toUpperCase();
            return code && chunk.lessons.some((row) => row.objectiveCode.toUpperCase() === code);
          });
          return hasObjective;
        });
        if (!pack) throw new Error("Could not resolve the source pack for a prepared chunk.");
        const importKey = `platform-curriculum-batch-v1:${activeCurriculumId}:${chunk.subjectId}:${pack.name}:${chunk.chunkIndex}`;
        const result = await platformCurriculumService.importChunk({
          curriculumId: activeCurriculumId,
          subjectId: chunk.subjectId,
          importKey,
          lessons: chunk.lessons,
        });
        savedLessons += result.lessons;
        savedQuestions += result.questions;
        savedChunks += 1;
        setProgress({ lessons: savedLessons, questions: savedQuestions, chunks: savedChunks });
      }
      setMessage(`Batch completed: ${savedLessons} central lesson drafts and ${savedQuestions} question drafts across ${savedChunks} chunks. Nothing has been published.`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["learning", "teacher-content-library"] }),
        queryClient.invalidateQueries({ queryKey: ["learning", "question-bank"] }),
      ]);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Unknown central import error.";
      setMessage(`Batch paused safely after ${savedChunks} acknowledged chunks (${savedLessons} lessons, ${savedQuestions} questions): ${reason} Retry with the same files to resume completed chunks.`);
    } finally {
      setImporting(false);
    }
  }

  const totalLessons = packs.reduce((sum, pack) => sum + pack.lessons.length, 0);
  const ready = Boolean(
    packs.length > 0 &&
    prepared.chunks.length > 0 &&
    prepared.errors.length === 0 &&
    !subjectCatalogues.isPending &&
    !alignments.isPending &&
    !subjectCatalogues.isError &&
    !alignments.isError &&
    !grades.isPending &&
    !grades.isError &&
    activeCurriculumId
  );

  if (!user) return <Panel>Sign in to continue.</Panel>;
  if (access.isPending) return <div className="h-48 animate-pulse rounded-2xl bg-slate-200" />;
  if (access.isError || access.data !== true) return <Panel>Platform curriculum administrator access is required. School teacher permissions do not grant access to the central catalogue.</Panel>;
  if (curricula.isError) return <Panel>The curriculum catalogue could not be loaded.</Panel>;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex items-center gap-3">
        <Link to="/teacher/content" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Back to content library"><ArrowLeft size={19} /></Link>
        <div>
          <p className="text-sm font-medium text-slate-500">Platform academic management</p>
          <h1 className="text-2xl font-bold text-slate-900">National curriculum batch import</h1>
          <p className="mt-1 text-sm text-slate-600">Select multiple subject packs. Official objective codes determine subject and grade; all records remain central drafts.</p>
          <Link to="/teacher/platform-curriculum/review" className="mt-2 inline-block text-sm font-semibold text-indigo-700 underline">Open central review queue</Link>
        </div>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">1. Curriculum</h2>
        <select value={activeCurriculumId} onChange={(event) => { setCurriculumId(event.target.value); setPacks([]); setProgress({ lessons: 0, questions: 0, chunks: 0 }); setMessage(""); }} className="input mt-3 w-full max-w-xl">
          {(curricula.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}
        </select>
        <p className="mt-2 text-xs text-slate-500">No school organization, class, student, assignment or progress record is selected or modified.</p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">2. Select the Markdown packs</h2>
        <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 px-5 py-8 text-center hover:bg-slate-50">
          <Files size={25} className="text-slate-500" />
          <span className="mt-2 text-sm font-semibold text-slate-800">Choose multiple .md teacher packs</span>
          <span className="mt-1 text-xs text-slate-500">All selected files are validated together before any database write.</span>
          <input type="file" accept=".md,text/markdown,text/plain" multiple onChange={onFilesChange} className="sr-only" />
        </label>
        {packs.length > 0 && <div className="mt-3 space-y-1 text-sm text-slate-700"><p><strong>{packs.length} packs</strong> · {totalLessons} lesson sections selected</p>{packs.map((pack) => <p key={pack.name} className="text-xs text-slate-500">{pack.name} · {pack.lessons.length} lessons</p>)}</div>}
        {fileError && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{fileError}</p>}
      </section>

      {packs.length > 0 && <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">3. Whole-batch validation</h2>
        <p className="mt-2 text-sm text-slate-600">{prepared.chunks.reduce((sum, chunk) => sum + chunk.lessons.length, 0)} lessons mapped into {prepared.chunks.length} resumable chunks · {prepared.chunks.reduce((sum, chunk) => sum + chunk.lessons.reduce((n, lesson) => n + lesson.questions.length, 0), 0)} grade-scoped questions prepared</p>
        {subjectCatalogues.isPending || alignments.isPending ? <p className="mt-3 text-sm text-slate-500">Loading all subject objectives and grade alignments…</p> : null}
        {(subjectCatalogues.isError || alignments.isError || grades.isError) && <p className="mt-3 text-sm text-red-700">Academic catalogue lookup failed. Import is disabled.</p>}
        {prepared.errors.length > 0 && <ul className="mt-3 max-h-64 list-disc space-y-1 overflow-y-auto pl-5 text-sm text-red-700">{prepared.errors.map((error) => <li key={error}>{error}</li>)}</ul>}
        {prepared.chunks.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{Array.from(new Set(prepared.chunks.map((chunk) => chunk.subjectName))).map((name) => <span key={name} className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700">{name}</span>)}</div>}
      </section>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">4. Import all validated drafts</h2>
        <p className="mt-1 text-sm text-slate-600">The batch runs in atomic chunks of up to 40 lessons. If interrupted, retry with the exact same files; completed chunks are acknowledged and skipped. Changed content under an existing import key is rejected.</p>
        {(progress.chunks > 0 || progress.lessons > 0) && <p className="mt-3 text-sm text-slate-700">Acknowledged: {progress.chunks} chunks · {progress.lessons} lessons · {progress.questions} questions</p>}
        {message && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{message}</p>}
        <div className="mt-4 flex items-center justify-between"><Link to="/teacher/content" className="text-sm font-medium text-slate-600">Cancel</Link><button type="button" onClick={importBatch} disabled={!ready || importing} className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"><Upload size={16} />{importing ? "Importing batch…" : "Import validated batch"}</button></div>
      </section>
    </div>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-600">{children}</div>;
}
