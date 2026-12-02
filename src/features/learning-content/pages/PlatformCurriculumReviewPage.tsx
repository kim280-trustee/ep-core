import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Send, Archive } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { learningContentService, platformCurriculumService } from "@/features/learning-content";
import type { LearningContentItem, LearningContentVersion } from "@/features/learning-content";

type ReviewItem = { item: LearningContentItem; version: LearningContentVersion | null };

export default function PlatformCurriculumReviewPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState("");
  const [questionPage, setQuestionPage] = useState(0);
  const [questionStatus, setQuestionStatus] = useState<"pending" | "all" | "draft" | "review" | "published" | "retired">("pending");
  const questionPageSize = 25;
  const access = useQuery({
    queryKey: ["learning", "platform-curriculum-admin", user?.id],
    queryFn: () => platformCurriculumService.isAdministrator(),
    enabled: Boolean(user?.id),
    retry: false,
  });
  const review = useQuery({
    queryKey: ["learning", "platform-curriculum-review"],
    queryFn: async (): Promise<ReviewItem[]> => {
      const items = (await learningContentService.listContent()).filter((item) => item.organizationId === null);
      return Promise.all(items.map(async (item) => {
        const versions = await learningContentService.listContentVersions(item.id);
        return { item, version: versions[0] ?? null };
      }));
    },
    enabled: access.data === true,
  });
  const questionReview = useQuery({
    queryKey: ["learning", "platform-curriculum-question-review", questionStatus, questionPage],
    queryFn: () => platformCurriculumService.listGlobalQuestionsForReview({
      page: questionPage,
      pageSize: questionPageSize,
      status: questionStatus,
    }),
    enabled: access.data === true,
  });

  async function transitionQuestion(id: string, status: "review" | "draft" | "published" | "retired") {
    setBusyId(id);
    setMessage("");
    try {
      await platformCurriculumService.transitionQuestion(id, status);
      await queryClient.invalidateQueries({ queryKey: ["learning", "platform-curriculum-question-review"] });
      setMessage("Question status changed to " + status + ".");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The question status could not be changed.");
    } finally {
      setBusyId("");
    }
  }

  async function transition(id: string, status: "review" | "draft" | "published" | "retired") {
    setBusyId(id);
    setMessage("");
    try {
      await platformCurriculumService.transitionContent(id, status);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["learning", "platform-curriculum-review"] }),
        queryClient.invalidateQueries({ queryKey: ["learning", "teacher-content-library"] }),
      ]);
      setMessage(`Content status changed to ${status}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The content status could not be changed.");
    } finally {
      setBusyId("");
    }
  }

  if (!user) return <Panel>Sign in to continue.</Panel>;
  if (access.isPending) return <div className="h-48 animate-pulse rounded-2xl bg-slate-200" />;
  if (access.isError || access.data !== true) return <Panel>Platform curriculum administrator access is required.</Panel>;

  const items = review.data ?? [];
  const pending = items.filter(({ item }) => item.status === "draft" || item.status === "review");
  const published = items.filter(({ item }) => item.status === "published");
  const questions = questionReview.data?.items ?? [];
  const questionTotal = questionReview.data?.total ?? 0;
  const questionPageCount = Math.max(1, Math.ceil(questionTotal / questionPageSize));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3"><Link to="/teacher/content" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><ArrowLeft size={19} /></Link><div><p className="text-sm text-slate-500">Platform academic management</p><h1 className="text-2xl font-bold text-slate-900">Central curriculum review</h1></div></div>
        <Link to="/teacher/platform-curriculum/import" className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white">Import another pack</Link>
      </header>
      {message && <p role="status" className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">{message}</p>}
      {review.isPending && <div className="h-40 animate-pulse rounded-2xl bg-slate-200" />}
      {review.isError && <Panel>Central curriculum drafts could not be loaded. Refresh and try again.</Panel>}
      {!review.isPending && !review.isError && <>
        <section className="grid gap-3 sm:grid-cols-3">
          <Stat label="Awaiting review" value={pending.length} />
          <Stat label="Published lessons" value={published.length} />
          <Stat label="Total central lessons" value={items.length} />
        </section>
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">Drafts and review queue</h2>
          {!pending.length && <Panel>No central lesson drafts are waiting for review.</Panel>}
          {pending.map(({ item, version }) => {
            const sections = Array.isArray(version?.body.sections) ? version.body.sections as Array<Record<string, unknown>> : [];
            return <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0"><p className="font-semibold text-slate-900">{item.title}</p><p className="mt-1 text-xs text-slate-500">{item.code} · {item.status} · Version {version?.versionNo ?? "missing"}</p></div>
                <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">Shared curriculum</span>
              </div>
              <div className="mt-4 space-y-3">{sections.map((section,index) => <div key={index}><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{String(section.title ?? section.type ?? "Section")}</p><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-800">{String(section.body ?? "")}</p></div>)}</div>
              <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                {item.status === "draft" && <button type="button" disabled={busyId === item.id || !version} onClick={() => void transition(item.id,"review")} className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><Send size={15} />Submit for review</button>}
                {item.status === "review" && <><button type="button" disabled={busyId === item.id} onClick={() => void transition(item.id,"published")} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Publish to all schools</button><button type="button" disabled={busyId === item.id} onClick={() => void transition(item.id,"draft")} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">Return to draft</button></>}
              </div>
            </article>;
          })}
        </section>
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-slate-900">Central assessment question review</h2>
          {questionReview.isPending && <div className="h-24 animate-pulse rounded-xl bg-slate-200" />}
          {questionReview.isError && <Panel>Central question drafts could not be loaded.</Panel>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <span>Show</span>
              <select
                value={questionStatus}
                onChange={(event) => { setQuestionStatus(event.target.value as typeof questionStatus); setQuestionPage(0); }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="pending">Needs review</option>
                <option value="draft">Draft</option>
                <option value="review">In review</option>
                <option value="published">Published</option>
                <option value="retired">Retired</option>
                <option value="all">All questions</option>
              </select>
            </label>
            <p className="text-sm text-slate-500">{questionTotal.toLocaleString()} questions · Page {questionPage + 1} of {questionPageCount}</p>
          </div>
          {!questionReview.isPending && !questionReview.isError && !questions.length && <Panel>No questions match this review filter.</Panel>}
          {questions.map((question) => {
            const promptValue = question.latestVersion?.prompt;
            const prompt = promptValue && typeof promptValue === "object" && !Array.isArray(promptValue)
              ? String((promptValue as Record<string, unknown>).text ?? "")
              : "";
            return <article key={question.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold text-slate-900">{question.code}</p><p className="mt-1 text-sm text-slate-700">{prompt || "Missing question prompt"}</p></div><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{question.status}</span></div>
              <div className="mt-3 flex flex-wrap gap-2">
                {question.status === "draft" && <button type="button" disabled={busyId === question.id || !question.latestVersion} onClick={() => void transitionQuestion(question.id,"review")} className="rounded-lg bg-amber-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Submit for review</button>}
                {question.status === "review" && <><button type="button" disabled={busyId === question.id} onClick={() => void transitionQuestion(question.id,"published")} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Publish question</button><button type="button" disabled={busyId === question.id} onClick={() => void transitionQuestion(question.id,"draft")} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">Return to draft</button></>}
              </div>
            </article>;
          })}
          {!questionReview.isPending && !questionReview.isError && questionTotal > questionPageSize && (
            <div className="flex items-center justify-between border-t border-slate-100 pt-4">
              <button type="button" disabled={questionPage === 0} onClick={() => setQuestionPage((page) => Math.max(0, page - 1))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40">Previous</button>
              <span className="text-xs text-slate-500">Showing {questionPage * questionPageSize + 1}–{Math.min((questionPage + 1) * questionPageSize, questionTotal)} of {questionTotal.toLocaleString()}</span>
              <button type="button" disabled={questionPage + 1 >= questionPageCount} onClick={() => setQuestionPage((page) => Math.min(questionPageCount - 1, page + 1))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40">Next</button>
            </div>
          )}
        </section>
        <section className="space-y-3"><h2 className="text-lg font-semibold text-slate-900">Published central lessons</h2>{published.length ? published.map(({item}) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4"><div><p className="font-medium text-slate-900">{item.title}</p><p className="text-xs text-slate-500">{item.code}</p></div><button type="button" disabled={busyId === item.id} onClick={() => void transition(item.id,"retired")} className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 disabled:opacity-50"><Archive size={15} />Retire</button></div>) : <Panel>No lessons have been published yet.</Panel>}</section>
      </>}
    </div>
  );
}

function Stat({label,value}:{label:string;value:number}) {
  return <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-sm text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold text-slate-900">{value}</p></div>;
}
function Panel({children}:{children:React.ReactNode}) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">{children}</div>;
}
