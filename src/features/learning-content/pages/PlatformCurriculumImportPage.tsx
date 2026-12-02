import { useMemo, useState, type ChangeEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Upload } from "lucide-react";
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

export default function PlatformCurriculumImportPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [curriculumId, setCurriculumId] = useState("");
  const [gradeLevelId, setGradeLevelId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [lessons, setLessons] = useState<ParsedTeacherPackLesson[]>([]);
  const [fileName, setFileName] = useState("");
  const [fileError, setFileError] = useState("");
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState({ lessons: 0, questions: 0 });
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
  const activeGradeId = gradeLevelId && grades.data?.some((grade) => grade.id === gradeLevelId)
    ? gradeLevelId
    : grades.data?.[0]?.id || "";
  const subjects = useQuery({
    queryKey: ["learning", "subjects", activeCurriculumId],
    queryFn: () => learningContentService.listSubjects(activeCurriculumId),
    enabled: Boolean(activeCurriculumId),
  });
  const activeSubjectId = subjectId && subjects.data?.some((subject) => subject.id === subjectId)
    ? subjectId
    : subjects.data?.[0]?.id || "";
  const catalogue = useQuery({
    queryKey: ["learning", "platform-import", "objectives", activeSubjectId],
    queryFn: async () => {
      const skills = await learningContentService.listSkills(activeSubjectId);
      const topics = (await Promise.all(skills.map((skill) => learningContentService.listTopics(skill.id)))).flat();
      return (await Promise.all(topics.map((topic) => learningContentService.listObjectives(topic.id)))).flat();
    },
    enabled: Boolean(activeSubjectId),
  });
  const alignments = useQuery({
    queryKey: ["learning", "platform-import", "alignments", activeCurriculumId],
    queryFn: () => learningContentService.listAlignments(undefined, activeCurriculumId),
    enabled: Boolean(activeCurriculumId),
  });

  const resolved = useMemo(() => {
    const errors: string[] = [];
    const rows: LearningPackImportLesson[] = [];
    const seen = new Set<string>();
    const objectives = catalogue.data ?? [];
    const mappings = alignments.data ?? [];
    const fallbackGrade = grades.data?.find((grade) => grade.id === activeGradeId);
    for (const lesson of lessons) {
      const code = lesson.objectiveCode?.toUpperCase();
      if (!code) {
        errors.push(`Lesson ${lesson.number}: central imports require an exact official objective code.`);
        continue;
      }
      const matches = objectives.filter((objective) => objective.code.toUpperCase() === code);
      if (matches.length !== 1) {
        errors.push(`Lesson ${lesson.number}: objective ${code} matched ${matches.length} objectives in this subject; no mapping was guessed.`);
        continue;
      }
      const objective = matches[0];
      const isShared = /(?:^|[-_])M46(?:[-_]|$)/i.test(code);
      const gradeCode = code.match(/(?:^|[-_])(M[1-6])(?:[-_]|$)/i)?.[1]?.toUpperCase();
      const targetGrade = isShared
        ? grades.data?.find((grade) => grade.code.toUpperCase() === "M4")
        : gradeCode
          ? grades.data?.find((grade) => grade.code.toUpperCase() === gradeCode)
          : fallbackGrade;
      if (!targetGrade) {
        errors.push(`Lesson ${lesson.number}: the objective grade could not be resolved in this curriculum.`);
        continue;
      }
      const isAligned = (gradeId: string) => mappings.some((alignment) =>
        alignment.objectiveId === objective.id &&
        alignment.curriculumId === activeCurriculumId &&
        alignment.gradeLevelId === gradeId
      );
      const questionGrades = isShared
        ? ["M4", "M5", "M6"].map((gradeCodeValue) => grades.data?.find((grade) => grade.code.toUpperCase() === gradeCodeValue))
        : [targetGrade];
      if (questionGrades.some((grade) => !grade || !isAligned(grade.id))) {
        errors.push(`Lesson ${lesson.number}: objective ${code} is not aligned to every required grade in this curriculum.`);
        continue;
      }
      const uniqueCode = `EP-${code}-LESSON`.replace(/[^A-Z0-9]+/gi, "-").replace(/^-|-$/g, "").toUpperCase();
      if (seen.has(uniqueCode)) {
        errors.push(`Lesson ${lesson.number}: objective ${code} appears more than once in this pack.`);
        continue;
      }
      seen.add(uniqueCode);
      rows.push({
        objectiveId: objective.id,
        objectiveCode: objective.code,
        gradeLevelId: targetGrade.id,
        title: lesson.title,
        learningOutcome: lesson.learningOutcome,
        activity: lesson.activity,
        teacherGuidance: lesson.packGuidance,
        questions: lesson.questions.flatMap((question) => questionGrades.map((grade) => ({
          code: `EP-${code}-${isShared ? `${grade!.code}-` : ""}Q${String(question.number).padStart(2, "0")}`,
          gradeLevelId: grade!.id,
          prompt: question.prompt,
          expectedAnswer: question.expectedAnswer,
        }))),
      });
    }
    return { rows, errors };
  }, [lessons, catalogue.data, alignments.data, activeCurriculumId, activeGradeId, grades.data]);

  async function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setLessons([]);
    setFileName("");
    setFileError("");
    setMessage("");
    setProgress({ lessons: 0, questions: 0 });
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".md")) {
      setFileError("Choose a Markdown (.md) teacher pack.");
      return;
    }
    try {
      setLessons(parseTeacherPackMarkdown(await file.text()));
      setFileName(file.name);
    } catch (error) {
      setFileError(error instanceof Error ? error.message : "The teacher pack could not be read.");
    }
  }

  async function importPack() {
    if (!activeCurriculumId || !activeSubjectId || !resolved.rows.length || resolved.errors.length) return;
    setImporting(true);
    setMessage("");
    let savedLessons = 0;
    let savedQuestions = 0;
    try {
      for (let offset = 0; offset < resolved.rows.length; offset += CHUNK_SIZE) {
        const chunkIndex = Math.floor(offset / CHUNK_SIZE);
        const importKey = `platform-curriculum-v1:${activeCurriculumId}:${activeSubjectId}:${fileName}:${chunkIndex}`;
        const result = await platformCurriculumService.importChunk({
          curriculumId: activeCurriculumId,
          subjectId: activeSubjectId,
          importKey,
          lessons: resolved.rows.slice(offset, offset + CHUNK_SIZE),
        });
        savedLessons += result.lessons;
        savedQuestions += result.questions;
        setProgress({ lessons: savedLessons, questions: savedQuestions });
      }
      setMessage(`Imported ${savedLessons} central lesson drafts and ${savedQuestions} question drafts. Nothing has been published.`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["learning", "teacher-content-library"] }),
        queryClient.invalidateQueries({ queryKey: ["learning", "question-bank"] }),
      ]);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Unknown central import error.";
      setMessage(savedLessons || savedQuestions
        ? `Partial pack import: ${savedLessons} lessons and ${savedQuestions} questions saved in completed chunks. The next chunk stopped: ${reason}`
        : `Nothing was imported: ${reason}`);
    } finally {
      setImporting(false);
    }
  }

  if (!user) return <Panel>Sign in to continue.</Panel>;
  if (access.isPending) return <div className="h-48 animate-pulse rounded-2xl bg-slate-200" />;
  if (access.isError || access.data !== true) return <Panel>Platform curriculum administrator access is required. School teacher permissions do not grant access to the central catalogue.</Panel>;
  if (curricula.isError) return <Panel>The curriculum catalogue could not be loaded.</Panel>;

  const ready = Boolean(fileName && lessons.length > 0 && resolved.rows.length === lessons.length &&
    resolved.errors.length === 0 && !catalogue.isPending && !alignments.isPending &&
    !catalogue.isError && !alignments.isError && activeCurriculumId && activeSubjectId);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="flex items-center gap-3">
        <Link to="/teacher/content" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Back to content library"><ArrowLeft size={19} /></Link>
        <div><p className="text-sm font-medium text-slate-500">Platform academic management</p><h1 className="text-2xl font-bold text-slate-900">Central curriculum import</h1><p className="mt-1 text-sm text-slate-600">Import validated packs once into the shared catalogue. Every record is saved as a draft for central review.</p><div className="mt-2 flex flex-wrap gap-4"><Link to="/teacher/platform-curriculum/batch-import" className="text-sm font-semibold text-indigo-700 underline">Open multi-subject batch importer</Link><Link to="/teacher/platform-curriculum/review" className="text-sm font-semibold text-indigo-700 underline">Open central review queue</Link></div></div>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">1. Academic scope</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <Field label="Curriculum"><select value={activeCurriculumId} onChange={(event) => { setCurriculumId(event.target.value); setGradeLevelId(""); setSubjectId(""); }} className="input w-full">{(curricula.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select></Field>
          <Field label="Fallback grade"><select value={activeGradeId} onChange={(event) => setGradeLevelId(event.target.value)} className="input w-full">{(grades.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select></Field>
          <Field label="Subject"><select value={activeSubjectId} onChange={(event) => setSubjectId(event.target.value)} className="input w-full">{(subjects.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select></Field>
        </div>
        <p className="mt-3 text-xs text-slate-500">No school organization, class or student is selected or modified by this workflow.</p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">2. Select one validated Markdown pack</h2>
        <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 px-5 py-8 text-center hover:bg-slate-50">
          <Upload size={24} className="text-slate-500" /><span className="mt-2 text-sm font-semibold text-slate-800">Choose one .md teacher pack</span><span className="mt-1 text-xs text-slate-500">Official objective codes and exactly three answer-keyed questions per lesson are required.</span>
          <input type="file" accept=".md,text/markdown,text/plain" onChange={onFileChange} className="sr-only" />
        </label>
        {fileName && <p className="mt-3 text-sm text-slate-700">Selected: <strong>{fileName}</strong> · {lessons.length} lesson sections</p>}
        {fileError && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{fileError}</p>}
      </section>

      {lessons.length > 0 && <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">3. Validate official objective mappings</h2>
        <p className="mt-2 text-sm text-slate-600">{resolved.rows.length} of {lessons.length} lessons mapped · {resolved.rows.reduce((sum, lesson) => sum + lesson.questions.length, 0)} grade-scoped questions prepared</p>
        {(catalogue.isError || alignments.isError) && <p className="mt-3 text-sm text-red-700">Academic catalogue lookup failed. Import is disabled.</p>}
        {resolved.errors.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-red-700">{resolved.errors.map((error) => <li key={error}>{error}</li>)}</ul>}
        <div className="mt-4 max-h-72 space-y-2 overflow-y-auto">{resolved.rows.map((lesson) => <div key={lesson.objectiveCode} className="rounded-lg border border-slate-200 px-3 py-2 text-sm"><strong>{lesson.objectiveCode}</strong> · {lesson.title}</div>)}</div>
      </section>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">4. Import central drafts</h2>
        <p className="mt-1 text-sm text-slate-600">Each lesson is stored once against its official objective. Questions are stored per aligned grade with protected answer keys. Drafts remain invisible to schools until centrally reviewed and published.</p>
        {(progress.lessons > 0 || progress.questions > 0) && <p className="mt-3 text-sm text-slate-700">Saved: {progress.lessons} lessons · {progress.questions} questions</p>}
        {message && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{message}</p>}
        <div className="mt-4 flex items-center justify-between"><Link to="/teacher/content" className="text-sm font-medium text-slate-600">Cancel</Link><button type="button" onClick={importPack} disabled={!ready || importing} className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"><Upload size={16} />{importing ? "Importing…" : "Import validated drafts"}</button></div>
      </section>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>{children}</label>;
}

function Panel({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-600">{children}</div>;
}
