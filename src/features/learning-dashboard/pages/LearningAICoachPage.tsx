import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { AlertCircle, BookOpen, MessageCircle, Mic, MicOff, Sparkles, Volume2 } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/core/auth";
import { organizationService } from "@/core/organization";
import { supabase } from "@/core/infrastructure/supabase/client";
import { learningEnrollmentService } from "@/features/learning-enrollment";
import { learningContentService } from "@/features/learning-content";
import { useTranslation } from "@/core/i18n/useTranslation";

type CoachResponse = {
  response: string;
  contentTitle: string;
  requiresTeacherGuidance: true;
  usage?: {
    usedLast24Hours: number;
    dailyLimit: number;
    remainingRequests: number;
    resetAt: string | null;
  };
};


type SpeechRecognitionAlternative = { transcript: string };
type SpeechRecognitionResult = {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternative;
};
type SpeechRecognitionResultList = {
  length: number;
  [index: number]: SpeechRecognitionResult;
};
type SpeechRecognitionEvent = {
  resultIndex: number;
  results: SpeechRecognitionResultList;
};
type SpeechRecognitionErrorEvent = { error: string };
type SpeechRecognitionInstance = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

function cleanTextForSpeech(markdown: string) {
  return markdown
    .replace(/\r\n?/g, "\n")
    .replace(/```[\w-]*\s*\n?([\s\S]*?)```/g, "$1")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/<https?:\/\/[^>]+>/g, "")
    .replace(/^\s{0,3}#{1,6}\s*/gm, "")
    .replace(/^\s{0,3}(?:[-*+]\s+|\d+[.)]\s+)/gm, "")
    .replace(/^\s{0,3}>\s?/gm, "")
    .replace(/^\s*\|?[-:| ]+\|[-:| ]*$/gm, "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\\\\([\\\\`*_{}[]()#+.!>|~-])/g, "$1")
    .replace(/[*_~]{1,3}/g, "")
    .replace(/[|]/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "and")
    .replace(/&lt;/gi, "less than")
    .replace(/&gt;/gi, "greater than")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[ \t]+/g, " ")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join(". ");
}
function errorFrom(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

export default function LearningAICoachPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [selectedOrganizationId, setSelectedOrganizationId] = useState("");
  const [selectedContentItemId, setSelectedContentItemId] = useState("");
  const [question, setQuestion] = useState("");
  const [answerDraft, setAnswerDraft] = useState("");
  const [language, setLanguage] = useState<"English" | "Thai" | "English and Thai">("English");
  const [speechLanguage, setSpeechLanguage] = useState<"en-US" | "th-TH">("en-US");
  const [isListening, setIsListening] = useState(false);
  const [speechError, setSpeechError] = useState("");
  const [speechOutputLanguage, setSpeechOutputLanguage] = useState<"en-US" | "th-TH">("en-US");
  const [isSpeaking, setIsSpeaking] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const browserWindow = typeof window === "undefined"
    ? null
    : window as Window & {
        SpeechRecognition?: SpeechRecognitionConstructor;
        webkitSpeechRecognition?: SpeechRecognitionConstructor;
      };
  const speechRecognitionConstructor = browserWindow?.SpeechRecognition
    ?? browserWindow?.webkitSpeechRecognition
    ?? null;

  useEffect(() => () => {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const startListening = () => {
    if (!speechRecognitionConstructor) {
      setSpeechError(t("studentUi.aiCoachSpeechUnsupported"));
      return;
    }
    if (generate.isPending) return;

    const recognition = new speechRecognitionConstructor();
    recognition.lang = speechLanguage;
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      let transcript = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) transcript += result[0]?.transcript ?? "";
      }
      const spokenText = transcript.trim();
      if (spokenText) {
        setQuestion((current) => [current.trim(), spokenText].filter(Boolean).join(" "));
        setSpeechError("");
      }
    };
    recognition.onerror = (event) => {
      setSpeechError(event.error === "not-allowed"
        ? t("studentUi.aiCoachMicrophoneDenied")
        : t("studentUi.aiCoachSpeechStopped"));
      setIsListening(false);
      recognitionRef.current = null;
    };
    recognition.onend = () => {
      setIsListening(false);
      if (recognitionRef.current === recognition) recognitionRef.current = null;
    };

    try {
      recognitionRef.current = recognition;
      recognition.start();
      setSpeechError("");
      setIsListening(true);
    } catch {
      recognitionRef.current = null;
      setIsListening(false);
      setSpeechError(t("studentUi.aiCoachMicrophoneStartError"));
    }
  };

  const stopListening = () => recognitionRef.current?.stop();

  const readResponseAloud = () => {
    const response = generate.data?.response;
    if (!response || typeof window === "undefined" || !("speechSynthesis" in window)) {
      setSpeechError(t("studentUi.aiCoachReadAloudUnsupported"));
      return;
    }
    window.speechSynthesis.cancel();
    const speechText = cleanTextForSpeech(response);
    if (!speechText) {
      setSpeechError(t("studentUi.aiCoachReadAloudUnsupported"));
      return;
    }
    const utterance = new SpeechSynthesisUtterance(speechText);
    utterance.lang = speechOutputLanguage;
    utterance.rate = 0.9;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => {
      setIsSpeaking(false);
      setSpeechError(t("studentUi.aiCoachAudioStopped"));
    };
    setSpeechError("");
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const stopSpeaking = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  };

  const membershipsQuery = useQuery({
    queryKey: ["learning-ai-coach", "memberships", user?.id],
    queryFn: () => learningEnrollmentService.listUserClasses(user!.id),
    enabled: Boolean(user?.id),
    staleTime: 30_000,
  });

  const organizationsQuery = useQuery({
    queryKey: ["learning-ai-coach", "organizations", user?.id],
    queryFn: () => organizationService.getOrganizations(),
    enabled: Boolean(user?.id),
    staleTime: 60_000,
  });

  const studentMemberships = (membershipsQuery.data ?? []).filter(
    (membership) => membership.status === "active" && membership.membershipType === "student",
  );
  const organizationIds = [...new Set(studentMemberships.map((membership) => membership.organizationId))];
  const organizationId = selectedOrganizationId && organizationIds.includes(selectedOrganizationId)
    ? selectedOrganizationId
    : organizationIds[0] ?? "";

  const contentQuery = useQuery({
    queryKey: ["learning-ai-coach", "published-content", user?.id, organizationId],
    queryFn: () => learningContentService.listContent(organizationId),
    enabled: Boolean(user?.id && organizationId),
  });

  const publishedItems = (contentQuery.data ?? []).filter((item) => item.status === "published");
  const contentItemId = publishedItems.some((item) => item.id === selectedContentItemId)
    ? selectedContentItemId
    : publishedItems[0]?.id ?? "";

  const generate = useMutation({
    mutationFn: async (submittedQuestion?: string): Promise<CoachResponse> => {
      if (!organizationId || !contentItemId) {
        throw new Error(t("studentUi.aiCoachChooseLesson"));
      }
      const { data, error } = await supabase.functions.invoke("learning-student-ai-coach", {
        body: {
          organizationId,
          contentItemId,
          question: (submittedQuestion ?? question).trim(),
          language,
        },
      });
      if (error) {
        const context = (error as { context?: { json?: () => Promise<{ error?: string }> } }).context;
        const details = await context?.json?.().catch(() => null);
        throw new Error(details?.error || error.message || t("studentUi.aiCoachError"));
      }
      if (!data || typeof data.response !== "string" || !data.response.trim()) {
        throw new Error(t("studentUi.aiCoachInvalidResponse"));
      }
      return data as CoachResponse;
    },
  });

  const fieldClass = "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";
  const labelClass = "block text-sm font-medium text-slate-700";

  if (!user) {
    return <section className="rounded-2xl border border-slate-200 bg-white p-6"><h1 className="text-xl font-bold">{t("studentUi.aiCoachTitle")}</h1><p className="mt-2 text-sm text-slate-600">{t("studentUi.aiCoachSignIn")}</p></section>;
  }

  if (membershipsQuery.isPending || organizationsQuery.isPending) {
    return <div className="h-56 animate-pulse rounded-2xl bg-slate-200" aria-label={t("studentUi.aiCoachLoading")} />;
  }

  if (membershipsQuery.isError || organizationsQuery.isError) {
    return <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5" role="alert"><h1 className="font-semibold text-slate-900">{t("studentUi.aiCoachAccessError")}</h1><p className="mt-1 text-sm text-amber-900">{t("studentUi.aiCoachAccessHelp")}</p></section>;
  }

  if (!studentMemberships.length) {
    return <section className="rounded-2xl border border-slate-200 bg-white p-6"><h1 className="text-xl font-bold">{t("studentUi.aiCoachTitle")}</h1><p className="mt-2 text-sm text-slate-600">{t("studentUi.aiCoachEnrollmentRequired")}</p></section>;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="rounded-3xl bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-800 p-6 text-white sm:p-8">
        <div className="flex items-center gap-2 text-indigo-200"><Sparkles size={19} /><span className="text-sm font-semibold">{t("studentUi.aiCoachGuidedPractice")}</span></div>
        <h1 className="mt-2 text-2xl font-bold sm:text-3xl">{t("studentUi.aiCoachTitle")}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">{t("studentUi.aiCoachIntro")}</p>
      </header>

      <section className="grid gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <form
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          onSubmit={(event) => { event.preventDefault(); generate.mutate(undefined); }}
        >
          <h2 className="font-bold text-slate-900">{t("studentUi.aiCoachWhatLearning")}</h2>
          <label className={labelClass}>{t("studentUi.school")}
            <select className={fieldClass} value={organizationId} onChange={(event) => { setSelectedOrganizationId(event.target.value); setSelectedContentItemId(""); generate.reset(); }} required>
              {organizationIds.map((id) => {
                const organization = (organizationsQuery.data ?? []).find((item) => item.id === id);
                return <option key={id} value={id}>{organization?.name ?? t("studentUi.schoolFallback") + " " + id.slice(0, 8)}</option>;
              })}
            </select>
          </label>
          <label className={labelClass}>{t("studentUi.publishedLesson")}
            <select className={fieldClass} value={contentItemId} onChange={(event) => { setSelectedContentItemId(event.target.value); generate.reset(); }} disabled={contentQuery.isPending || publishedItems.length === 0} required>
              {publishedItems.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </label>
          {contentQuery.isPending && <p className="text-xs text-slate-500">{t("studentUi.aiCoachLoadingLessons")}</p>}
          {contentQuery.isError && <p className="text-sm text-red-700" role="alert">{t("studentUi.aiCoachLessonsLoadError")}</p>}
          {contentQuery.isSuccess && publishedItems.length === 0 && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{t("studentUi.aiCoachNoPublishedLessons")}</p>}
          <label className={labelClass}>{t("studentUi.responseLanguage")}
            <select className={fieldClass} value={language} onChange={(event) => setLanguage(event.target.value as typeof language)}>
              <option value="English">{t("studentUi.english")}</option><option value="Thai">{t("studentUi.thai")}</option><option value="English and Thai">{t("studentUi.englishThai")}</option>
            </select>
          </label>
          <label className={labelClass}>{t("studentUi.yourQuestion")}
            <textarea className={fieldClass} rows={5} value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={600} required placeholder={t("studentUi.aiCoachQuestionPlaceholder")} />
          </label>
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex flex-wrap items-end gap-3">
              <label className={labelClass + " min-w-36 flex-1"}>{t("studentUi.aiCoachSpokenLanguage")}
                <select className={fieldClass} value={speechLanguage} onChange={(event) => setSpeechLanguage(event.target.value as typeof speechLanguage)} disabled={isListening}>
                  <option value="en-US">{t("studentUi.english")}</option>
                  <option value="th-TH">{t("studentUi.thai")}</option>
                </select>
              </label>
              <button type="button" onClick={isListening ? stopListening : startListening} disabled={generate.isPending || (!speechRecognitionConstructor && !isListening)} className="inline-flex items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-white px-4 py-2.5 text-sm font-semibold text-indigo-800 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50">
                {isListening ? <MicOff size={17} /> : <Mic size={17} />}
                {isListening ? t("studentUi.aiCoachStopMicrophone") : t("studentUi.aiCoachSpeakQuestion")}
              </button>
            </div>
            {isListening && <p className="text-sm font-medium text-indigo-800" role="status">{t("studentUi.aiCoachListening")}</p>}
            {speechError && <p className="text-sm text-red-700" role="alert">{speechError}</p>}
            {!speechRecognitionConstructor && <p className="text-xs text-slate-600">{t("studentUi.aiCoachNoSpeechRecognition")}</p>}
            <p className="text-xs leading-5 text-slate-600">{t("studentUi.aiCoachSpeechPrivacy")}</p>
          </div>
          <p className="text-xs leading-5 text-slate-500">{t("studentUi.aiCoachPersonalInfoWarning")}</p>
          <button type="submit" disabled={generate.isPending || !contentItemId || !question.trim() || contentQuery.isError} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-600 disabled:cursor-not-allowed disabled:opacity-50">
            <MessageCircle size={17} />{generate.isPending ? t("studentUi.aiCoachPreparing") : t("studentUi.aiCoachHelpMeUnderstand")}
          </button>
          <p className="text-xs text-slate-500">{t("studentUi.aiCoachDisclaimer")}</p>
        </form>

        <section className="min-h-72 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-live="polite">
          <div className="flex items-center gap-3"><span className="rounded-xl bg-indigo-50 p-2 text-indigo-700"><BookOpen size={20} /></span><div><h2 className="font-bold text-slate-900">{t("studentUi.aiCoachLearningHelp")}</h2><p className="text-xs text-slate-500">{t("studentUi.aiCoachBasedOnLesson")}</p></div></div>
          {generate.isError && <div className="mt-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800" role="alert"><AlertCircle size={18} className="mt-0.5 shrink-0" /><p className="text-sm">{errorFrom(generate.error, t("studentUi.aiCoachError"))}</p></div>}
          {!generate.data && !generate.isError && <div className="mt-8 rounded-xl border border-dashed border-slate-300 p-6 text-center"><Sparkles className="mx-auto text-slate-400" size={26} /><p className="mt-3 font-semibold text-slate-800">{t("studentUi.aiCoachReady")}</p><p className="mt-1 text-sm text-slate-500">{t("studentUi.aiCoachReadyHelp")}</p><Link to="/learning/assignments" className="mt-4 inline-flex text-sm font-semibold text-indigo-700 hover:text-indigo-900">{t("studentUi.aiCoachReviewAssignments")}</Link></div>}
          {generate.data && <div className="mt-5 space-y-4"><div className="rounded-xl bg-indigo-50 p-4"><p className="text-xs font-semibold uppercase tracking-wide text-indigo-800">{t("studentUi.lesson")}</p><p className="mt-1 font-semibold text-slate-900">{generate.data.contentTitle}</p></div><div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex flex-wrap items-end gap-3">
                <label className={labelClass + " min-w-36 flex-1"}>{t("studentUi.aiCoachReadAloudLanguage")}
                  <select className={fieldClass} value={speechOutputLanguage} onChange={(event) => setSpeechOutputLanguage(event.target.value as typeof speechOutputLanguage)} disabled={isSpeaking}>
                    <option value="en-US">{t("studentUi.englishVoice")}</option>
                    <option value="th-TH">{t("studentUi.thaiVoice")}</option>
                  </select>
                </label>
                <button type="button" onClick={isSpeaking ? stopSpeaking : readResponseAloud} className="inline-flex items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-white px-4 py-2.5 text-sm font-semibold text-indigo-800 hover:bg-indigo-50">
                  {isSpeaking ? <MicOff size={17} /> : <Volume2 size={17} />}
                  {isSpeaking ? t("studentUi.aiCoachStopAudio") : t("studentUi.aiCoachReadResponseAloud")}
                </button>
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-600">{t("studentUi.aiCoachAudioHelp")}</p>
            </div><div className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-800">{generate.data.response}</div><form className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4" onSubmit={(event) => { event.preventDefault(); const submittedAnswer = answerDraft.trim(); if (!submittedAnswer || generate.isPending) return; setQuestion(submittedAnswer); setAnswerDraft(""); generate.mutate("Please check my answers to the practice questions in your previous explanation. Explain any mistakes and show the correct answers: " + submittedAnswer); }}>
              <label className={labelClass}>{t("studentUi.aiCoachYourAnswers")}
                <textarea className={fieldClass} rows={3} value={answerDraft} onChange={(event) => setAnswerDraft(event.target.value)} maxLength={600} required placeholder={t("studentUi.aiCoachAnswersPlaceholder")} />
              </label>
              <button type="submit" disabled={!answerDraft.trim() || generate.isPending} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-600 disabled:cursor-not-allowed disabled:opacity-50">{generate.isPending ? t("studentUi.aiCoachPreparing") : t("studentUi.aiCoachCheckAnswers")}</button>
            </form>{generate.data.usage && <p className="border-t pt-3 text-xs text-slate-500">{generate.data.usage.remainingRequests} {t("studentUi.aiCoachRequestsOf")} {generate.data.usage.dailyLimit} {t("studentUi.aiCoachRequestsRemaining")}</p>}<p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">{t("studentUi.aiCoachTeacherHelp")}</p></div>}
        </section>
      </section>
    </div>
  );
}
