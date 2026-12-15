import { useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/core/auth";
import { useTranslation } from "@/core/i18n/useTranslation";
import { organizationService } from "@/core/organization";
import { learningEnrollmentService } from "@/features/learning-enrollment";
import { learningContentService } from "@/features/learning-content";
import { learningVocabularyService } from "../services/learning-vocabulary.service";
import type {
  LearningVocabularyEntry,
  VocabularyEntryStatus,
  VocabularyDifficulty,
  VocabularyProgressStatus,
} from "../types/learning-vocabulary.types";

const inputClass = "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200";
const primaryButton = "inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButton = "inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";


type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
};
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

const vocabularyCsvHeaders = [
  "word", "definition", "exampleSentence", "translation", "pronunciation",
  "partOfSpeech", "topic", "languageCode", "translationLanguageCode",
  "difficulty", "wordForms", "synonyms", "antonyms",
] as const;

function parseCsv(text: string, t: (key: string) => string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') { cell += '"'; i += 1; }
      else quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(cell); cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else {
      cell += char;
    }
  }
  if (quoted) throw new Error(t("vocabularyUi.csvUnclosedQuote"));
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((item) => item.some((value) => value.trim() !== ""));
}

function csvCell(value: string | null | undefined): string {
  const normalized = value ?? "";
  const safeValue = /^[\t\n\r ]*[=+\-@]/.test(normalized) ? "'" + normalized : normalized;
  return /[",\r\n]/.test(safeValue) ? '"' + safeValue.replace(/"/g, '""') + '"' : safeValue;
}

function downloadVocabularyCsv(entries: LearningVocabularyEntry[], filename: string) {
  const rows = [
    [...vocabularyCsvHeaders, "status"].join(","),
    ...entries.map((entry) => [
      entry.word, entry.definition, entry.exampleSentence, entry.translation, entry.pronunciation,
      entry.partOfSpeech, entry.topic, entry.languageCode, entry.translationLanguageCode,
      entry.difficulty, entry.wordForms.join("; "), entry.synonyms.join("; "), entry.antonyms.join("; "), entry.status,
    ].map((value) => csvCell(value)).join(",")),
  ];
  const blob = new Blob(["\uFEFF", rows.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

type VocabularyForm = {
  word: string;
  wordForms: string;
  synonyms: string;
  antonyms: string;
  definition: string;
  exampleSentence: string;
  translation: string;
  pronunciation: string;
  partOfSpeech: string;
  topic: string;
  languageCode: string;
  translationLanguageCode: string;
  difficulty: VocabularyDifficulty;
  status: VocabularyEntryStatus;
};

const emptyForm: VocabularyForm = {
  word: "",
  wordForms: "",
  synonyms: "",
  antonyms: "",
  definition: "",
  exampleSentence: "",
  translation: "",
  pronunciation: "",
  partOfSpeech: "",
  topic: "",
  languageCode: "en",
  translationLanguageCode: "",
  difficulty: "beginner",
  status: "draft",
};

function parseWordList(value: string): string[] {
  return [...new Set(value.split(/[\n,;]/).map((item) => item.trim()).filter(Boolean))];
}

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block text-sm font-medium text-slate-700">{label}{children}</label>;
}

function statusLabel(status: VocabularyProgressStatus | undefined, t: (key: string) => string) {
  if (status === "known") return t("vocabularyUi.statusKnown");
  if (status === "learning") return t("vocabularyUi.statusNeedsPractice");
  return t("vocabularyUi.statusNotStudied");
}

export function LearningVocabularyPage({ audience }: { audience: "teacher" | "student" }) {
  const { t } = useTranslation();
  const { user, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const isTeacher = audience === "teacher";
  const [selectedOrganizationId, setSelectedOrganizationId] = useState("");
  const [search, setSearch] = useState("");
  const [showDueOnly, setShowDueOnly] = useState(false);
  const [selectedTopic, setSelectedTopic] = useState("all");
  const [selectedDifficulty, setSelectedDifficulty] = useState<"all" | VocabularyDifficulty>("all");
  const [editingEntryId, setEditingEntryId] = useState("");
  const [form, setForm] = useState<VocabularyForm>(emptyForm);
  const [practiceEntryId, setPracticeEntryId] = useState("");
  const [answerRevealed, setAnswerRevealed] = useState(false);
  const [speechNotice, setSpeechNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const [detailsEntryId, setDetailsEntryId] = useState("");
  const [editingTranslationId, setEditingTranslationId] = useState("");
  const [editingExampleId, setEditingExampleId] = useState("");
  const [objectiveId, setObjectiveId] = useState("");
  const [translationForm, setTranslationForm] = useState({ languageCode: "th", translation: "", pronunciation: "", transliteration: "", audioUrl: "" });
  const [exampleForm, setExampleForm] = useState({ languageCode: "en", sentence: "", translationLanguageCode: "th", translatedSentence: "", sequenceNo: 1 });
  const csvInputRef = useRef<HTMLInputElement>(null);
  const [csvBusy, setCsvBusy] = useState(false);
  const [csvMessage, setCsvMessage] = useState("");


  const membershipsQuery = useQuery({
    queryKey: ["learning-vocabulary", "memberships", user?.id, audience],
    queryFn: () => learningEnrollmentService.listUserClasses(user!.id),
    enabled: Boolean(user?.id) && !authLoading,
    staleTime: 30_000,
  });
  const relevantMemberships = (membershipsQuery.data ?? []).filter(
    (membership) => membership.status === "active" && membership.membershipType === audience,
  );
  const organizationIds = [...new Set(relevantMemberships.map((membership) => membership.organizationId))];

  const organizationsQuery = useQuery({
    queryKey: ["learning-vocabulary", "organizations", user?.id],
    queryFn: () => organizationService.getOrganizations(),
    enabled: Boolean(user?.id) && !authLoading,
    staleTime: 60_000,
  });
  const accessibleOrganizations = organizationsQuery.data ?? [];
  const organizationOptions = organizationIds.map((id) => ({
    id,
    name: accessibleOrganizations.find((organization) => organization.id === id)?.name ?? "School " + id.slice(0, 8),
  }));
  const organizationId = selectedOrganizationId && organizationIds.includes(selectedOrganizationId)
    ? selectedOrganizationId
    : organizationIds[0] ?? "";

  const entriesQuery = useQuery({
    queryKey: ["learning-vocabulary", "entries", organizationId, audience],
    queryFn: () => learningVocabularyService.listEntries(organizationId, isTeacher),
    enabled: Boolean(organizationId) && !membershipsQuery.isPending,
  });
  const progressQuery = useQuery({
    queryKey: ["learning-vocabulary", "progress", organizationId, user?.id],
    queryFn: () => learningVocabularyService.listProgress(organizationId, user!.id),
    enabled: !isTeacher && Boolean(organizationId && user?.id) && !membershipsQuery.isPending,
    // Refresh the due list as review deadlines pass, even if the student leaves the page open.
    refetchInterval: isTeacher ? false : 60_000,
  });
  const reviewClockQuery = useQuery({
    queryKey: ["learning-vocabulary", "review-clock"],
    queryFn: () => Date.now(),
    enabled: !isTeacher && Boolean(user?.id),
    refetchInterval: isTeacher ? false : 60_000,
    staleTime: 0,
  });
  const teacherAnalyticsQuery = useQuery({
    queryKey: ["learning-vocabulary", "teacher-analytics", organizationId],
    queryFn: () => learningVocabularyService.getTeacherAnalytics(organizationId),
    enabled: isTeacher && Boolean(organizationId) && !membershipsQuery.isPending,
    refetchInterval: isTeacher ? 60_000 : false,
  });

  const entries = entriesQuery.data ?? [];
  const progress = progressQuery.data ?? [];
  const detailsEntry = entries.find((entry) => entry.id === detailsEntryId);
  const translationsQuery = useQuery({
    queryKey: ["learning-vocabulary", "translations", organizationId, detailsEntryId],
    queryFn: () => learningVocabularyService.listTranslations(organizationId, detailsEntryId),
    enabled: Boolean(organizationId && detailsEntryId),
  });
  const examplesQuery = useQuery({
    queryKey: ["learning-vocabulary", "examples", organizationId, detailsEntryId],
    queryFn: () => learningVocabularyService.listExamples(organizationId, detailsEntryId),
    enabled: Boolean(organizationId && detailsEntryId),
  });
  const objectiveLinksQuery = useQuery({
    queryKey: ["learning-vocabulary", "objective-links", organizationId, detailsEntryId],
    queryFn: () => learningVocabularyService.listObjectiveLinks(organizationId, detailsEntryId),
    enabled: Boolean(organizationId && detailsEntryId),
  });
  const objectivesQuery = useQuery({
    queryKey: ["learning-vocabulary", "objectives", organizationId],
    queryFn: () => learningContentService.listObjectives(),
    enabled: Boolean(organizationId),
    staleTime: 60_000,
  });
  const progressByEntryId = new Map(progress.map((item) => [item.vocabularyEntryId, item]));
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const availableTopics = [...new Set(entries.map((entry) => entry.topic?.trim()).filter((topic): topic is string => Boolean(topic)))].sort((a, b) => a.localeCompare(b));
  const filteredEntries = entries.filter((entry) =>
    (selectedTopic === "all" || (entry.topic ?? "").trim() === selectedTopic)
    && (selectedDifficulty === "all" || entry.difficulty === selectedDifficulty)
    && [entry.word, entry.definition, entry.translation ?? "", entry.topic ?? "", entry.partOfSpeech ?? "", ...entry.wordForms, ...entry.synonyms, ...entry.antonyms]
      .some((value) => value.toLocaleLowerCase().includes(normalizedSearch)),
  );
  const isDue = (entry: LearningVocabularyEntry) => {
    const saved = progressByEntryId.get(entry.id);
    return !saved || new Date(saved.nextReviewAt).getTime() <= (reviewClockQuery.data ?? 0);
  };
  const dueCount = isTeacher ? 0 : filteredEntries.filter(isDue).length;
  const visibleEntries = !isTeacher && showDueOnly ? filteredEntries.filter(isDue) : filteredEntries;
  const orderedFilteredEntries = isTeacher
    ? visibleEntries
    : [...visibleEntries].sort((left, right) => Number(isDue(right)) - Number(isDue(left)));
  const practiceEntry = entries.find((entry) => entry.id === practiceEntryId);

  const playWordAudio = (word: string, languageCode: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setSpeechNotice(t("vocabularyUi.audioUnsupported"));
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = languageCode || "en";
    window.speechSynthesis.speak(utterance);
    setSpeechNotice(t("vocabularyUi.audioPlaying"));
  };

  const checkSpokenWord = (word: string, languageCode: string) => {
    const speechWindow = window as Window & {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setSpeechNotice(t("vocabularyUi.speechUnsupported"));
      return;
    }
    const recognition = new Recognition();
    recognition.lang = languageCode || "en";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    let receivedResult = false;
    setSpeechNotice(t("vocabularyUi.speechListening"));
    recognition.onresult = (event) => {
      receivedResult = true;
      const transcript = event.results[0]?.[0]?.transcript ?? "";
      const normalize = (value: string) => value.normalize("NFKD").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      const matched = normalize(transcript) === normalize(word);
      setSpeechNotice(matched
        ? t("vocabularyUi.speechMatched")
        : t("vocabularyUi.speechHeardPrefix") + transcript + t("vocabularyUi.speechHeardSuffix"));
    };
    recognition.onerror = () => setSpeechNotice(t("vocabularyUi.speechFailed"));
    recognition.onend = () => {
      if (!receivedResult) setSpeechNotice(t("vocabularyUi.speechNoWord"));
    };
    try { recognition.start(); } catch { setSpeechNotice(t("vocabularyUi.speechStartFailed")); }
  };


  const saveMutation = useMutation({
    mutationFn: (action: () => Promise<unknown>) => action(),
    onSuccess: async () => {
      setActionError("");
      setActionNotice(t("vocabularyUi.changesSaved"));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["learning-vocabulary", "entries", organizationId] }),
        queryClient.invalidateQueries({ queryKey: ["learning-vocabulary", "teacher-analytics", organizationId] }),
      ]);
      if (detailsEntryId) {
        await queryClient.invalidateQueries({ queryKey: ["learning-vocabulary", "translations", organizationId, detailsEntryId] });
        await queryClient.invalidateQueries({ queryKey: ["learning-vocabulary", "examples", organizationId, detailsEntryId] });
        await queryClient.invalidateQueries({ queryKey: ["learning-vocabulary", "objective-links", organizationId, detailsEntryId] });
      }
    },
    onError: (error) => {
      setActionNotice("");
      setActionError(errorMessage(error, t("vocabularyUi.requestFailed")));
    },
  });

  const progressMutation = useMutation({
    mutationFn: (input: {
      organizationId: string;
      vocabularyEntryId: string;
      status: VocabularyProgressStatus;
    }) => learningVocabularyService.recordReview({
      organizationId: input.organizationId,
      vocabularyEntryId: input.vocabularyEntryId,
      isCorrect: input.status === "known",
    }),
    onSuccess: async (result, input) => {
      setActionError("");
      setActionNotice(result.status === "known"
        ? t("vocabularyUi.wordMastered")
        : input.status === "known"
          ? t("vocabularyUi.correctRecorded")
          : t("vocabularyUi.reviewRecorded"));
      await queryClient.invalidateQueries({ queryKey: ["learning-vocabulary", "progress", input.organizationId, user?.id] });
      const currentIndex = orderedFilteredEntries.findIndex((entry) => entry.id === input.vocabularyEntryId);
      setPracticeEntryId(orderedFilteredEntries[currentIndex + 1]?.id ?? "");
      setAnswerRevealed(false);
    },
    onError: (error) => {
      setActionNotice("");
      setActionError(errorMessage(error, t("vocabularyUi.requestFailed")));
    },
  });


  const importVocabularyCsv = async (file: File) => {
    if (!user || !organizationId || !isTeacher) return;
    setCsvBusy(true);
    setCsvMessage("");
    setActionError("");
    setActionNotice("");
    let imported = 0;
    try {
      const rows = parseCsv((await file.text()).replace(/^\uFEFF/, ""), t);
      if (rows.length < 2) throw new Error(t("vocabularyUi.csvHeaderAndRowRequired"));
      if (rows.length - 1 > 500) throw new Error(t("vocabularyUi.csvMaxEntries"));
      const headers = rows[0].map((value) => value.trim());
      if (!headers.includes("word") || !headers.includes("definition")) {
        throw new Error(t("vocabularyUi.csvRequiredColumns"));
      }
      const column = (row: string[], name: string) => {
        const index = headers.indexOf(name);
        return index < 0 ? "" : (row[index] ?? "").trim();
      };
      const languagePattern = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
      const validDifficulties = new Set<VocabularyDifficulty>(["beginner", "intermediate", "advanced"]);
      const importRows = rows.slice(1).map((row, index) => {
        const word = column(row, "word");
        const definition = column(row, "definition");
        const languageCode = (column(row, "languageCode") || "en").toLowerCase();
        const difficultyText = column(row, "difficulty") || "beginner";
        if (!word || !definition) throw new Error(t("vocabularyUi.csvRow") + " " + (index + 2) + ": " + t("vocabularyUi.csvWordDefinitionRequired"));
        if (!languagePattern.test(languageCode)) throw new Error(t("vocabularyUi.csvRow") + " " + (index + 2) + ": " + t("vocabularyUi.csvInvalidLanguageCode"));
        if (!validDifficulties.has(difficultyText as VocabularyDifficulty)) throw new Error(t("vocabularyUi.csvRow") + " " + (index + 2) + ": " + t("vocabularyUi.csvInvalidDifficulty"));
        const translationLanguageCode = column(row, "translationLanguageCode").toLowerCase();
        if (translationLanguageCode && !languagePattern.test(translationLanguageCode)) throw new Error(t("vocabularyUi.csvRow") + " " + (index + 2) + ": " + t("vocabularyUi.csvInvalidTranslationLanguageCode"));
        return {
          word, definition, languageCode, translationLanguageCode: translationLanguageCode || null,
          exampleSentence: column(row, "exampleSentence") || null,
          translation: column(row, "translation") || null,
          pronunciation: column(row, "pronunciation") || null,
          partOfSpeech: column(row, "partOfSpeech") || null,
          topic: column(row, "topic") || null,
          difficulty: difficultyText as VocabularyDifficulty,
          wordForms: column(row, "wordForms").split(";").map((item) => item.trim()).filter(Boolean),
          synonyms: column(row, "synonyms").split(";").map((item) => item.trim()).filter(Boolean),
          antonyms: column(row, "antonyms").split(";").map((item) => item.trim()).filter(Boolean),
        };
      });
      const existingKeys = new Set(entries.map((entry) => entry.word.trim().toLocaleLowerCase() + "::" + entry.languageCode.toLowerCase()));
      const seenKeys = new Set<string>();
      importRows.forEach((item, index) => {
        const key = item.word.trim().toLocaleLowerCase() + "::" + item.languageCode.toLowerCase();
        if (existingKeys.has(key)) throw new Error(t("vocabularyUi.csvRow") + " " + (index + 2) + ": \"" + item.word + "\" " + t("vocabularyUi.csvDuplicateExisting") + " " + item.languageCode + ". " + t("vocabularyUi.csvDuplicateExistingHelp"));
        if (seenKeys.has(key)) throw new Error(t("vocabularyUi.csvRow") + " " + (index + 2) + ": \"" + item.word + "\" " + t("vocabularyUi.csvDuplicateInFile"));
        seenKeys.add(key);
      });
      for (const item of importRows) {
        await learningVocabularyService.createEntry({
          ...item,
          tenantId: user.tenantId,
          organizationId,
          status: "draft",
          createdBy: user.id,
          updatedBy: user.id,
        });
        imported += 1;
      }
      setCsvMessage(imported + " " + t("vocabularyUi.csvImportedAsDrafts"));
      await queryClient.invalidateQueries({ queryKey: ["learning-vocabulary", "entries", organizationId] });
    } catch (error) {
      setCsvMessage(imported > 0
        ? imported + " " + t("vocabularyUi.csvPartialImportHelp") + " " + errorMessage(error, t("vocabularyUi.requestFailed"))
        : errorMessage(error, t("vocabularyUi.requestFailed")) + " " + t("vocabularyUi.csvNoRowsImported"));
    } finally {
      setCsvBusy(false);
      if (csvInputRef.current) csvInputRef.current.value = "";
    }
  };

  const submitEntry = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || !organizationId) return;
    if (!form.word.trim() || !form.definition.trim()) {
      setActionError(t("vocabularyUi.wordDefinitionRequired"));
      return;
    }
    const languageCodePattern = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
    if (!languageCodePattern.test(form.languageCode.trim().toLowerCase())) {
      setActionError(t("vocabularyUi.validLanguageCode"));
      return;
    }
    if (form.translationLanguageCode.trim() && !languageCodePattern.test(form.translationLanguageCode.trim().toLowerCase())) {
      setActionError(t("vocabularyUi.validTranslationLanguageCode"));
      return;
    }
    const input = {
      tenantId: user.tenantId,
      organizationId,
      word: form.word.trim(),
      wordForms: parseWordList(form.wordForms),
      synonyms: parseWordList(form.synonyms),
      antonyms: parseWordList(form.antonyms),
      definition: form.definition.trim(),
      exampleSentence: form.exampleSentence,
      translation: form.translation,
      pronunciation: form.pronunciation,
      partOfSpeech: form.partOfSpeech,
      topic: form.topic,
      languageCode: form.languageCode.trim().toLowerCase(),
      translationLanguageCode: form.translationLanguageCode,
      difficulty: form.difficulty,
      status: form.status,
      createdBy: user.id,
      updatedBy: user.id,
    };
    try {
      if (editingEntryId) {
        await saveMutation.mutateAsync(() => learningVocabularyService.updateEntry(editingEntryId, {
          word: input.word,
          wordForms: input.wordForms,
          synonyms: input.synonyms,
          antonyms: input.antonyms,
          definition: input.definition,
          exampleSentence: input.exampleSentence,
          translation: input.translation,
          pronunciation: input.pronunciation,
          partOfSpeech: input.partOfSpeech,
          topic: input.topic,
          languageCode: input.languageCode,
          translationLanguageCode: input.translationLanguageCode,
          difficulty: input.difficulty,
          status: input.status,
          updatedBy: user.id,
        }));
      } else {
        await saveMutation.mutateAsync(() => learningVocabularyService.createEntry(input));
      }
      setEditingEntryId("");
      setForm(emptyForm);
    } catch {
      // The mutation displays the actionable error above the editor.
    }
  };

  const openDetails = (entryId: string) => {
    setDetailsEntryId(entryId);
    setEditingTranslationId("");
    setEditingExampleId("");
    setTranslationForm({ languageCode: "th", translation: "", pronunciation: "", transliteration: "", audioUrl: "" });
    setExampleForm({ languageCode: "en", sentence: "", translationLanguageCode: "th", translatedSentence: "", sequenceNo: 1 });
  };

  const submitTranslation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || !organizationId || !detailsEntryId || !translationForm.translation.trim()) return;
    const languageCode = translationForm.languageCode.trim().toLowerCase();
    if (!/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(languageCode)) {
      setActionError(t("vocabularyUi.validTranslationLanguageCodeExample"));
      return;
    }
    try {
      if (editingTranslationId) {
        await saveMutation.mutateAsync(() => learningVocabularyService.updateTranslation(editingTranslationId, {
          translation: translationForm.translation,
          pronunciation: translationForm.pronunciation,
          transliteration: translationForm.transliteration,
          audioUrl: translationForm.audioUrl,
          updatedBy: user.id,
        }));
      } else {
        await saveMutation.mutateAsync(() => learningVocabularyService.createTranslation({
          tenantId: user.tenantId, organizationId, vocabularyEntryId: detailsEntryId,
          languageCode, translation: translationForm.translation,
          pronunciation: translationForm.pronunciation, transliteration: translationForm.transliteration,
          audioUrl: translationForm.audioUrl, createdBy: user.id, updatedBy: user.id,
        }));
      }
      setEditingTranslationId("");
      setTranslationForm({ languageCode: "th", translation: "", pronunciation: "", transliteration: "", audioUrl: "" });
    } catch {
      // The shared mutation state displays the actionable error.
    }
  };

  const submitExample = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || !organizationId || !detailsEntryId || !exampleForm.sentence.trim()) return;
    const languageCode = exampleForm.languageCode.trim().toLowerCase();
    const translationLanguageCode = exampleForm.translationLanguageCode.trim().toLowerCase();
    const validCode = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
    if (!validCode.test(languageCode) || (translationLanguageCode && !validCode.test(translationLanguageCode))) {
      setActionError(t("vocabularyUi.validExampleLanguageCodes"));
      return;
    }
    try {
      if (editingExampleId) {
        await saveMutation.mutateAsync(() => learningVocabularyService.updateExample(editingExampleId, {
          languageCode, sentence: exampleForm.sentence,
          translationLanguageCode: translationLanguageCode || null,
          translatedSentence: exampleForm.translatedSentence,
          sequenceNo: exampleForm.sequenceNo, updatedBy: user.id,
        }));
      } else {
        await saveMutation.mutateAsync(() => learningVocabularyService.createExample({
          tenantId: user.tenantId, organizationId, vocabularyEntryId: detailsEntryId,
          languageCode, sentence: exampleForm.sentence,
          translationLanguageCode: translationLanguageCode || null,
          translatedSentence: exampleForm.translatedSentence,
          sequenceNo: exampleForm.sequenceNo, createdBy: user.id, updatedBy: user.id,
        }));
      }
      setEditingExampleId("");
      setExampleForm({ languageCode: "en", sentence: "", translationLanguageCode: "th", translatedSentence: "", sequenceNo: (examplesQuery.data?.length ?? 0) + 2 });
    } catch {
      // The shared mutation state displays the actionable error.
    }
  };

  const editTranslation = (translation: NonNullable<typeof translationsQuery.data>[number]) => {
    setEditingTranslationId(translation.id);
    setTranslationForm({
      languageCode: translation.languageCode, translation: translation.translation,
      pronunciation: translation.pronunciation ?? "", transliteration: translation.transliteration ?? "",
      audioUrl: translation.audioUrl ?? "",
    });
    setActionError("");
    setActionNotice("");
  };

  const editExample = (example: NonNullable<typeof examplesQuery.data>[number]) => {
    setEditingExampleId(example.id);
    setExampleForm({
      languageCode: example.languageCode, sentence: example.sentence,
      translationLanguageCode: example.translationLanguageCode ?? "",
      translatedSentence: example.translatedSentence ?? "", sequenceNo: example.sequenceNo,
    });
    setActionError("");
    setActionNotice("");
  };

  const editEntry = (entry: LearningVocabularyEntry) => {
    setEditingEntryId(entry.id);
    setForm({
      word: entry.word,
      wordForms: entry.wordForms.join(", "),
      synonyms: entry.synonyms.join(", "),
      antonyms: entry.antonyms.join(", "),
      definition: entry.definition,
      exampleSentence: entry.exampleSentence ?? "",
      translation: entry.translation ?? "",
      pronunciation: entry.pronunciation ?? "",
      partOfSpeech: entry.partOfSpeech ?? "",
      topic: entry.topic ?? "",
      languageCode: entry.languageCode,
      translationLanguageCode: entry.translationLanguageCode ?? "",
      difficulty: entry.difficulty,
      status: entry.status,
    });
    setActionError("");
    setActionNotice("");
  };

  const archiveEntry = (entry: LearningVocabularyEntry) => {
    if (!user) return;
    saveMutation.mutate(() => learningVocabularyService.updateEntry(entry.id, {
      status: "archived",
      updatedBy: user.id,
    }));
    if (editingEntryId === entry.id) {
      setEditingEntryId("");
      setForm(emptyForm);
    }
  };

  if (authLoading) {
    return <div className="h-36 animate-pulse rounded-2xl bg-slate-200" />;
  }
  if (!user) {
    return <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">{t("vocabularyUi.signIn")}</div>;
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="rounded-2xl bg-slate-900 p-6 text-white sm:p-8">
        <p className="text-sm font-semibold text-slate-300">E&P Learning · {t("vocabularyUi.vocabulary")}</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{isTeacher ? t("vocabularyUi.vocabularyLibrary") : t("vocabularyUi.vocabularyPractice")}</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-300">
          {isTeacher
            ? t("vocabularyUi.teacherIntro")
            : "Study published words, reveal meanings, and record whether each word is known or needs more practice."}
        </p>
        {organizationOptions.length > 1 && (
          <label className="mt-5 block max-w-xl text-sm font-medium text-slate-200">{t("vocabularyUi.school")}
            <select className="mt-1 w-full rounded-xl border border-white/20 bg-slate-800 px-3 py-2.5 text-sm text-white" value={organizationId} onChange={(event) => { setSelectedOrganizationId(event.target.value); setPracticeEntryId(""); setAnswerRevealed(false); setEditingEntryId(""); setForm(emptyForm); }}>
              {organizationOptions.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
            </select>
          </label>
        )}
      </header>

      {actionError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"><div className="flex items-start justify-between gap-3"><p>{actionError}</p><button type="button" className="font-semibold" onClick={() => setActionError("")}>{t("vocabularyUi.dismiss")}</button></div></div>}
      {actionNotice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"><div className="flex items-start justify-between gap-3"><p>{actionNotice}</p><button type="button" className="font-semibold" onClick={() => setActionNotice("")}>{t("vocabularyUi.dismiss")}</button></div></div>}

      {membershipsQuery.isPending && <div className="rounded-xl bg-white p-5 text-sm text-slate-500">{t("vocabularyUi.loadingMemberships")}</div>}
      {membershipsQuery.isError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">{t("vocabularyUi.membershipsLoadError")} <button type="button" className="font-semibold underline" onClick={() => void membershipsQuery.refetch()}>{t("vocabularyUi.retry")}</button></div>}
      {!membershipsQuery.isPending && !membershipsQuery.isError && !organizationIds.length && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          {isTeacher ? t("vocabularyUi.noTeacherMembership") : t("vocabularyUi.noStudentMembership")}
        </div>
      )}
      {organizationId && entriesQuery.isPending && <div className="h-32 animate-pulse rounded-2xl bg-slate-200" />}
      {organizationId && entriesQuery.isError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">{t("vocabularyUi.entriesLoadError")} <button type="button" className="font-semibold underline" onClick={() => void entriesQuery.refetch()}>{t("vocabularyUi.retry")}</button></div>}
      {!isTeacher && organizationId && progressQuery.isError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{t("vocabularyUi.progressLoadError")} <button type="button" className="font-semibold underline" onClick={() => void progressQuery.refetch()}>{t("vocabularyUi.retry")}</button></div>}

      {organizationId && !entriesQuery.isPending && !entriesQuery.isError && (
        <>
          {isTeacher && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="mb-4">
                <h2 className="text-lg font-semibold text-slate-950">{t("vocabularyUi.studentReviewAnalytics")}</h2>
                <p className="mt-1 text-sm leading-6 text-slate-500">{t("vocabularyUi.analyticsPrivacyHelp")}</p>
              </div>
              {teacherAnalyticsQuery.isPending && <p className="text-sm text-slate-500">{t("vocabularyUi.loadingAnalytics")}</p>}
              {teacherAnalyticsQuery.isError && <p role="alert" className="text-sm text-red-700">{t("vocabularyUi.analyticsLoadError")} <button type="button" className="underline" onClick={() => void teacherAnalyticsQuery.refetch()}>{t("vocabularyUi.retry")}</button></p>}
              {teacherAnalyticsQuery.data && (() => {
                const stats = teacherAnalyticsQuery.data;
                const totals = stats.reduce((sum, item) => ({
                  practiced: sum.practiced + item.studentsPracticed,
                  known: sum.known + item.studentsKnown,
                  due: sum.due + item.studentsDue,
                  reviews: sum.reviews + item.reviewCount,
                  correct: sum.correct + item.correctCount,
                  incorrect: sum.incorrect + item.incorrectCount,
                }), { practiced: 0, known: 0, due: 0, reviews: 0, correct: 0, incorrect: 0 });
                const accuracy = totals.correct + totals.incorrect
                  ? Math.round((totals.correct / (totals.correct + totals.incorrect)) * 1000) / 10
                  : 0;
                return <>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {[
                      { label: t("vocabularyUi.publishedWords"), value: stats.length },
                      { label: t("vocabularyUi.reviewAttempts"), value: totals.reviews },
                      { label: t("vocabularyUi.correctAnswers"), value: accuracy + "%" },
                      { label: t("vocabularyUi.dueReviews"), value: totals.due },
                    ].map((item) => <div key={item.label} className="rounded-xl bg-slate-50 p-4"><p className="text-sm text-slate-500">{item.label}</p><p className="mt-1 text-2xl font-semibold text-slate-950">{item.value}</p></div>)}
                  </div>
                  <div className="mt-5 overflow-x-auto">
                    <table className="min-w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-3 py-3">{t("vocabularyUi.word")}</th><th className="px-3 py-3">{t("vocabularyUi.topic")}</th><th className="px-3 py-3">{t("vocabularyUi.practiced")}</th><th className="px-3 py-3">{t("vocabularyUi.known")}</th><th className="px-3 py-3">{t("vocabularyUi.due")}</th><th className="px-3 py-3">{t("vocabularyUi.reviews")}</th><th className="px-3 py-3">{t("vocabularyUi.accuracy")}</th></tr></thead>
                      <tbody className="divide-y divide-slate-100">
                        {stats.map((item) => <tr key={item.vocabularyEntryId}><td className="px-3 py-3 font-medium text-slate-900">{item.word}</td><td className="px-3 py-3 text-slate-600">{item.topic || "—"}</td><td className="px-3 py-3 tabular-nums">{item.studentsPracticed}</td><td className="px-3 py-3 tabular-nums">{item.studentsKnown}</td><td className="px-3 py-3 tabular-nums">{item.studentsDue}</td><td className="px-3 py-3 tabular-nums">{item.reviewCount}</td><td className="px-3 py-3 tabular-nums">{item.accuracyPercent}%</td></tr>)}
                        {!stats.length && <tr><td className="px-3 py-4 text-slate-500" colSpan={7}>{t("vocabularyUi.publishToCollectAnalytics")}</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </>;
              })()}
            </section>
          )}
          {isTeacher && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-slate-950">{editingEntryId ? t("vocabularyUi.editVocabularyEntry") : t("vocabularyUi.addVocabularyEntry")}</h2>
                  <p className="mt-1 text-sm leading-6 text-slate-500">{t("vocabularyUi.teacherEntryHelp")}</p>
                </div>
              </div>
              <form className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" onSubmit={submitEntry}>
                <Field label={t("vocabularyUi.wordPhrase")}><input className={inputClass} required maxLength={120} value={form.word} onChange={(event) => setForm((current) => ({ ...current, word: event.target.value }))} placeholder={t("vocabularyUi.wordPlaceholder")} /></Field>
                <Field label={t("vocabularyUi.partOfSpeech")}><input className={inputClass} maxLength={40} value={form.partOfSpeech} onChange={(event) => setForm((current) => ({ ...current, partOfSpeech: event.target.value }))} placeholder={t("vocabularyUi.partOfSpeechPlaceholder")} /></Field>
                <Field label={t("vocabularyUi.topic")}><input className={inputClass} maxLength={120} value={form.topic} onChange={(event) => setForm((current) => ({ ...current, topic: event.target.value }))} placeholder={t("vocabularyUi.topicPlaceholder")} /></Field>
                <Field label={t("vocabularyUi.wordForms")}><input className={inputClass} maxLength={500} value={form.wordForms} onChange={(event) => setForm((current) => ({ ...current, wordForms: event.target.value }))} placeholder={t("vocabularyUi.wordFormsPlaceholder")} /><span className="mt-1 block text-xs font-normal text-slate-500">{t("vocabularyUi.wordFormsHelp")}</span></Field>
                <Field label={t("vocabularyUi.synonyms")}><input className={inputClass} maxLength={500} value={form.synonyms} onChange={(event) => setForm((current) => ({ ...current, synonyms: event.target.value }))} placeholder={t("vocabularyUi.synonymsPlaceholder")} /></Field>
                <Field label={t("vocabularyUi.antonyms")}><input className={inputClass} maxLength={500} value={form.antonyms} onChange={(event) => setForm((current) => ({ ...current, antonyms: event.target.value }))} placeholder={t("vocabularyUi.antonymsPlaceholder")} /></Field>
                <Field label={t("vocabularyUi.languageCode")}><input className={inputClass} required maxLength={20} value={form.languageCode} onChange={(event) => setForm((current) => ({ ...current, languageCode: event.target.value }))} placeholder="en" /></Field>
                <Field label={t("vocabularyUi.translation")}><input className={inputClass} maxLength={500} value={form.translation} onChange={(event) => setForm((current) => ({ ...current, translation: event.target.value }))} placeholder={t("vocabularyUi.optionalTranslationPlaceholder")} /></Field>
                <Field label={t("vocabularyUi.translationLanguageCode")}><input className={inputClass} maxLength={20} value={form.translationLanguageCode} onChange={(event) => setForm((current) => ({ ...current, translationLanguageCode: event.target.value }))} placeholder={t("vocabularyUi.translationLanguageOptionalPlaceholder")} /></Field>
                <Field label={t("vocabularyUi.pronunciation")}><input className={inputClass} maxLength={200} value={form.pronunciation} onChange={(event) => setForm((current) => ({ ...current, pronunciation: event.target.value }))} placeholder={t("vocabularyUi.pronunciationPlaceholder")} /></Field>
                <Field label={t("vocabularyUi.difficulty")}><select className={inputClass} value={form.difficulty} onChange={(event) => setForm((current) => ({ ...current, difficulty: event.target.value as VocabularyDifficulty }))}><option value="beginner">{t("vocabularyUi.beginner")}</option><option value="intermediate">{t("vocabularyUi.intermediate")}</option><option value="advanced">{t("vocabularyUi.advanced")}</option></select></Field>
                <Field label={t("vocabularyUi.publicationStatus")}><select className={inputClass} value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as VocabularyEntryStatus }))}><option value="draft">{t("vocabularyUi.draftTeacherOnly")}</option><option value="published">{t("vocabularyUi.publishedStudentVisible")}</option><option value="archived">{t("vocabularyUi.archived")}</option></select></Field>
                <div className="md:col-span-2 xl:col-span-3"><Field label={t("vocabularyUi.definition")}><textarea className={inputClass} required rows={3} maxLength={3000} value={form.definition} onChange={(event) => setForm((current) => ({ ...current, definition: event.target.value }))} placeholder={t("vocabularyUi.definitionPlaceholder")} /></Field></div>
                <div className="md:col-span-2 xl:col-span-3"><Field label={t("vocabularyUi.exampleSentence")}><textarea className={inputClass} rows={2} maxLength={2000} value={form.exampleSentence} onChange={(event) => setForm((current) => ({ ...current, exampleSentence: event.target.value }))} placeholder={t("vocabularyUi.exampleSentencePlaceholder")} /></Field></div>
                <div className="flex flex-wrap items-end gap-2 md:col-span-2 xl:col-span-3">
                  <button type="submit" className={primaryButton} disabled={saveMutation.isPending}>{saveMutation.isPending ? t("vocabularyUi.saving") : editingEntryId ? t("vocabularyUi.saveEntry") : t("vocabularyUi.createEntry")}</button>
                  {editingEntryId && <button type="button" className={secondaryButton} onClick={() => { setEditingEntryId(""); setForm(emptyForm); }}>{t("vocabularyUi.cancelEdit")}</button>}
                </div>
              </form>
            </section>
          )}

          { !isTeacher && practiceEntry && (
            <section className="rounded-2xl border border-indigo-200 bg-indigo-50 p-6 sm:p-8" aria-labelledby="practice-card-title">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">{t("vocabularyUi.flashcardPractice")}</p>
                  <h2 id="practice-card-title" className="mt-2 text-2xl font-bold text-slate-950">{practiceEntry.word}</h2>
                  {practiceEntry.partOfSpeech && <p className="mt-1 text-sm text-slate-600">{practiceEntry.partOfSpeech}</p>}
                  {practiceEntry.pronunciation && <p className="mt-2 text-sm text-slate-600">{t("vocabularyUi.pronunciation")}: {practiceEntry.pronunciation}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" className={secondaryButton} onClick={() => playWordAudio(practiceEntry.word, practiceEntry.languageCode)}>{t("vocabularyUi.listenPronunciation")}</button>
                    <button type="button" className={secondaryButton} onClick={() => checkSpokenWord(practiceEntry.word, practiceEntry.languageCode)}>{t("vocabularyUi.checkSpokenWord")}</button>
                  </div>
                  {speechNotice && <p role="status" className="mt-2 max-w-xl text-xs leading-5 text-slate-600">{speechNotice}</p>}
                </div>
                <button type="button" className={secondaryButton} onClick={() => { setPracticeEntryId(""); setAnswerRevealed(false); setSpeechNotice(""); }}>{t("vocabularyUi.closePractice")}</button>
              </div>
              {!answerRevealed ? (
                <button type="button" className={primaryButton + " mt-5"} onClick={() => setAnswerRevealed(true)}>{t("vocabularyUi.revealMeaning")}</button>
              ) : (
                <>
                  <div className="mt-5 rounded-xl border border-indigo-100 bg-white p-4">
                    <h3 className="font-semibold text-slate-900">{t("vocabularyUi.definition")}</h3>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{practiceEntry.definition}</p>
                    {practiceEntry.translation && <p className="mt-3 text-sm text-slate-700"><span className="font-semibold">{t("vocabularyUi.translation")}:</span> {practiceEntry.translation}</p>}
                    {practiceEntry.exampleSentence && <p className="mt-3 text-sm text-slate-700"><span className="font-semibold">{t("vocabularyUi.example")}:</span> {practiceEntry.exampleSentence}</p>}
                  </div>
                  <p className="mt-4 text-sm text-slate-600">{t("vocabularyUi.howWellKnowWord")}</p>
                  <div className="mt-3 flex flex-wrap gap-3">
                    <button type="button" className={primaryButton} disabled={progressMutation.isPending} onClick={() => progressMutation.mutate({ organizationId, vocabularyEntryId: practiceEntry.id, status: "known" })}>{t("vocabularyUi.iKnewIt")}</button>
                    <button type="button" className={secondaryButton} disabled={progressMutation.isPending} onClick={() => progressMutation.mutate({ organizationId, vocabularyEntryId: practiceEntry.id, status: "learning" })}>{t("vocabularyUi.needMorePractice")}</button>
                  </div>
                </>
              )}
            </section>
          )}

          {detailsEntry && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="vocabulary-details-heading">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t("vocabularyUi.dictionaryDetails")}</p>
                  <h2 id="vocabulary-details-heading" className="mt-1 text-xl font-bold text-slate-950">{detailsEntry.word}</h2>
                  <p className="mt-1 text-sm text-slate-500">{t("vocabularyUi.dictionaryDetailsHelp")}</p>
                </div>
                <button type="button" className={secondaryButton} onClick={() => { setDetailsEntryId(""); setEditingTranslationId(""); setEditingExampleId(""); }}>{t("vocabularyUi.closeDetails")}</button>
              </div>
              <div className="mt-5 grid gap-6 xl:grid-cols-2">
                <div className="space-y-4">
                  <div>
                    <h3 className="font-semibold text-slate-900">{t("vocabularyUi.translations")}</h3>
                    {translationsQuery.isPending && <p className="mt-2 text-sm text-slate-500">{t("vocabularyUi.loadingTranslations")}</p>}
                    {translationsQuery.isError && <p role="alert" className="mt-2 text-sm text-red-700">{t("vocabularyUi.translationsLoadError")} <button type="button" className="underline" onClick={() => void translationsQuery.refetch()}>{t("vocabularyUi.retry")}</button></p>}
                    {translationsQuery.data?.map((translation) => (
                      <article key={translation.id} className="mt-2 rounded-xl border border-slate-200 p-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">{translation.translation} <span className="text-xs font-normal text-slate-500">({translation.languageCode})</span></p>
                            {translation.transliteration && <p className="mt-1 text-sm text-slate-600">{t("vocabularyUi.transliteration")}: {translation.transliteration}</p>}
                            {translation.pronunciation && <p className="mt-1 text-sm text-slate-600">{t("vocabularyUi.pronunciation")}: {translation.pronunciation}</p>}
                            {translation.audioUrl && <audio className="mt-2 max-w-full" controls preload="none" src={translation.audioUrl}>{t("vocabularyUi.audioNotSupported")}</audio>}
                          </div>
                          {isTeacher && <button type="button" className={secondaryButton} onClick={() => editTranslation(translation)}>{t("vocabularyUi.edit")}</button>}
                        </div>
                      </article>
                    ))}
                    {!translationsQuery.isPending && !translationsQuery.isError && !translationsQuery.data?.length && <p className="mt-2 text-sm text-slate-500">{t("vocabularyUi.noAdditionalTranslations")}</p>}
                  </div>
                  {isTeacher && (
                    <form className="rounded-xl bg-slate-50 p-4" onSubmit={(event) => void submitTranslation(event)}>
                      <h4 className="font-semibold text-slate-900">{editingTranslationId ? t("vocabularyUi.editTranslation") : t("vocabularyUi.addTranslation")}</h4>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <Field label={t("vocabularyUi.languageCode")}><input className={inputClass} required disabled={Boolean(editingTranslationId)} maxLength={20} value={translationForm.languageCode} onChange={(event) => setTranslationForm((current) => ({ ...current, languageCode: event.target.value }))} placeholder={t("vocabularyUi.languageCodePlaceholder")} /></Field>
                        <Field label={t("vocabularyUi.translation")}><input className={inputClass} required maxLength={1000} value={translationForm.translation} onChange={(event) => setTranslationForm((current) => ({ ...current, translation: event.target.value }))} /></Field>
                        <Field label={t("vocabularyUi.pronunciation")}><input className={inputClass} maxLength={200} value={translationForm.pronunciation} onChange={(event) => setTranslationForm((current) => ({ ...current, pronunciation: event.target.value }))} /></Field>
                        <Field label={t("vocabularyUi.transliteration")}><input className={inputClass} maxLength={200} value={translationForm.transliteration} onChange={(event) => setTranslationForm((current) => ({ ...current, transliteration: event.target.value }))} /></Field>
                        <div className="sm:col-span-2"><Field label={t("vocabularyUi.audioUrl")}><input className={inputClass} type="url" maxLength={2000} value={translationForm.audioUrl} onChange={(event) => setTranslationForm((current) => ({ ...current, audioUrl: event.target.value }))} placeholder="https://…" /></Field></div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="submit" className={primaryButton} disabled={saveMutation.isPending}>{saveMutation.isPending ? t("vocabularyUi.saving") : editingTranslationId ? t("vocabularyUi.saveTranslation") : t("vocabularyUi.addTranslation")}</button>
                        {editingTranslationId && <button type="button" className={secondaryButton} onClick={() => { setEditingTranslationId(""); setTranslationForm({ languageCode: "th", translation: "", pronunciation: "", transliteration: "", audioUrl: "" }); }}>{t("vocabularyUi.cancel")}</button>}
                      </div>
                    </form>
                  )}
                </div>
                <div className="space-y-4">
                  <div>
                    <h3 className="font-semibold text-slate-900">{t("vocabularyUi.exampleSentences")}</h3>
                    {examplesQuery.isPending && <p className="mt-2 text-sm text-slate-500">{t("vocabularyUi.loadingExamples")}</p>}
                    {examplesQuery.isError && <p role="alert" className="mt-2 text-sm text-red-700">{t("vocabularyUi.examplesLoadError")} <button type="button" className="underline" onClick={() => void examplesQuery.refetch()}>{t("vocabularyUi.retry")}</button></p>}
                    {examplesQuery.data?.map((example) => (
                      <article key={example.id} className="mt-2 rounded-xl border border-slate-200 p-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm leading-6 text-slate-800">{example.sentence}</p>
                            {example.translatedSentence && <p className="mt-1 text-sm text-slate-600">{example.translatedSentence} <span className="text-xs">({example.translationLanguageCode})</span></p>}
                          </div>
                          {isTeacher && <div className="flex gap-2"><button type="button" className={secondaryButton} onClick={() => editExample(example)}>{t("vocabularyUi.edit")}</button><button type="button" className={secondaryButton} disabled={saveMutation.isPending} onClick={() => saveMutation.mutate(() => learningVocabularyService.deleteExample(example.id))}>{t("vocabularyUi.delete")}</button></div>}
                        </div>
                      </article>
                    ))}
                    {!examplesQuery.isPending && !examplesQuery.isError && !examplesQuery.data?.length && <p className="mt-2 text-sm text-slate-500">{t("vocabularyUi.noExampleSentences")}</p>}
                  </div>
                  {isTeacher && (
                    <form className="rounded-xl bg-slate-50 p-4" onSubmit={(event) => void submitExample(event)}>
                      <h4 className="font-semibold text-slate-900">{editingExampleId ? t("vocabularyUi.editExample") : t("vocabularyUi.addExampleSentence")}</h4>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <Field label={t("vocabularyUi.sentenceLanguage")}><input className={inputClass} required maxLength={20} value={exampleForm.languageCode} onChange={(event) => setExampleForm((current) => ({ ...current, languageCode: event.target.value }))} /></Field>
                        <Field label={t("vocabularyUi.sequence")}><input className={inputClass} type="number" min={1} required value={exampleForm.sequenceNo} onChange={(event) => setExampleForm((current) => ({ ...current, sequenceNo: Number(event.target.value) }))} /></Field>
                        <div className="sm:col-span-2"><Field label={t("vocabularyUi.exampleSentence")}><textarea className={inputClass} required rows={2} maxLength={2000} value={exampleForm.sentence} onChange={(event) => setExampleForm((current) => ({ ...current, sentence: event.target.value }))} /></Field></div>
                        <Field label={t("vocabularyUi.translationLanguage")}><input className={inputClass} maxLength={20} value={exampleForm.translationLanguageCode} onChange={(event) => setExampleForm((current) => ({ ...current, translationLanguageCode: event.target.value }))} /></Field>
                        <Field label={t("vocabularyUi.translatedExample")}><input className={inputClass} maxLength={2000} value={exampleForm.translatedSentence} onChange={(event) => setExampleForm((current) => ({ ...current, translatedSentence: event.target.value }))} /></Field>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="submit" className={primaryButton} disabled={saveMutation.isPending}>{saveMutation.isPending ? t("vocabularyUi.saving") : editingExampleId ? t("vocabularyUi.saveExample") : t("vocabularyUi.addExample")}</button>
                        {editingExampleId && <button type="button" className={secondaryButton} onClick={() => { setEditingExampleId(""); setExampleForm({ languageCode: "en", sentence: "", translationLanguageCode: "th", translatedSentence: "", sequenceNo: (examplesQuery.data?.length ?? 0) + 1 }); }}>{t("vocabularyUi.cancel")}</button>}
                      </div>
                    </form>
                  )}
                </div>
              </div>
              <div className="mt-6 border-t border-slate-200 pt-5">
                <h3 className="font-semibold text-slate-900">{t("vocabularyUi.curriculumAlignment")}</h3>
                <p className="mt-1 text-sm text-slate-500">{t("vocabularyUi.curriculumAlignmentHelp")}</p>
                {objectiveLinksQuery.isPending && <p className="mt-2 text-sm text-slate-500">{t("vocabularyUi.loadingObjectiveLinks")}</p>}
                {objectiveLinksQuery.isError && <p role="alert" className="mt-2 text-sm text-red-700">{t("vocabularyUi.objectiveLinksLoadError")} <button type="button" className="underline" onClick={() => void objectiveLinksQuery.refetch()}>{t("vocabularyUi.retry")}</button></p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {objectiveLinksQuery.data?.map((link) => {
                    const objective = objectivesQuery.data?.find((item) => item.id === link.objectiveId);
                    return <span key={link.id} className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700">{objective ? `${objective.code} · ${objective.name}` : t("vocabularyUi.objective") + " " + link.objectiveId.slice(0, 8)}{isTeacher && <button type="button" className="font-bold" aria-label={t("vocabularyUi.removeObjectiveLink")} onClick={() => saveMutation.mutate(() => learningVocabularyService.unlinkObjective(link.id))}>×</button>}</span>;
                  })}
                  {!objectiveLinksQuery.isPending && !objectiveLinksQuery.isError && !objectiveLinksQuery.data?.length && <p className="text-sm text-slate-500">{t("vocabularyUi.noCurriculumObjectives")}</p>}
                </div>
                {isTeacher && (
                  <form className="mt-4 flex flex-col gap-3 sm:flex-row" onSubmit={(event) => {
                    event.preventDefault();
                    if (!user || !organizationId || !detailsEntryId || !objectiveId) return;
                    saveMutation.mutate(() => learningVocabularyService.linkObjective({
                      tenantId: user.tenantId, organizationId, vocabularyEntryId: detailsEntryId,
                      objectiveId, createdBy: user.id,
                    }));
                    setObjectiveId("");
                  }}>
                    <label className="min-w-0 flex-1 text-sm font-medium text-slate-700">{t("vocabularyUi.learningObjective")}
                      <select className={inputClass} value={objectiveId} required onChange={(event) => setObjectiveId(event.target.value)}>
                        <option value="">{t("vocabularyUi.chooseObjective")}</option>
                        {(objectivesQuery.data ?? []).map((objective) => <option key={objective.id} value={objective.id}>{objective.code} · {objective.name}</option>)}
                      </select>
                    </label>
                    <button type="submit" className={primaryButton} disabled={saveMutation.isPending || objectivesQuery.isPending}>{saveMutation.isPending ? t("vocabularyUi.saving") : t("vocabularyUi.linkObjective")}</button>
                  </form>
                )}
                {isTeacher && objectivesQuery.isError && <p role="alert" className="mt-2 text-sm text-red-700">{t("vocabularyUi.objectivesLoadError")} <button type="button" className="underline" onClick={() => void objectivesQuery.refetch()}>{t("vocabularyUi.retry")}</button></p>}
              </div>
            </section>
          )}

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-950">{isTeacher ? t("vocabularyUi.schoolVocabularyBank") : t("vocabularyUi.wordsToStudy")}</h2>
                {isTeacher && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" className={secondaryButton} onClick={() => downloadVocabularyCsv(entries, "ep-learning-vocabulary.csv")} disabled={!entries.length}>{t("vocabularyUi.exportCsv")}</button>
                    <button type="button" className={secondaryButton} onClick={() => downloadVocabularyCsv([], "ep-learning-vocabulary-template.csv")}>{t("vocabularyUi.downloadCsvTemplate")}</button>
                    <button type="button" className={secondaryButton} onClick={() => csvInputRef.current?.click()} disabled={csvBusy}>{csvBusy ? t("vocabularyUi.importing") : t("vocabularyUi.importCsv")}</button>
                    <input ref={csvInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importVocabularyCsv(file); }} />
                  </div>
                )}
                {isTeacher && csvMessage && <p role="status" className="mt-3 text-sm text-slate-700">{csvMessage}</p>}
                <p className="mt-1 text-sm text-slate-500">{filteredEntries.length} {t("vocabularyUi.of")} {entries.length} {t("vocabularyUi.entries")}{!isTeacher ? ` · ${dueCount} {t("vocabularyUi.dueForReview")}` : ""}</p>
              </div>
              <label className="block w-full sm:max-w-sm"><span className="text-sm font-medium text-slate-700">{t("vocabularyUi.searchWordsLabel")}</span><input className={inputClass} type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("vocabularyUi.searchVocabularyPlaceholder")} /></label>
              <label className="block min-w-40 text-sm font-medium text-slate-700">{t("vocabularyUi.topic")}<select className={inputClass} value={selectedTopic} onChange={(event) => setSelectedTopic(event.target.value)}><option value="all">{t("vocabularyUi.allTopics")}</option>{availableTopics.map((topic) => <option key={topic} value={topic}>{topic}</option>)}</select></label>
              <label className="block min-w-40 text-sm font-medium text-slate-700">{t("vocabularyUi.difficulty")}<select className={inputClass} value={selectedDifficulty} onChange={(event) => setSelectedDifficulty(event.target.value as "all" | VocabularyDifficulty)}><option value="all">{t("vocabularyUi.allLevels")}</option><option value="beginner">{t("vocabularyUi.beginner")}</option><option value="intermediate">{t("vocabularyUi.intermediate")}</option><option value="advanced">{t("vocabularyUi.advanced")}</option></select></label>
              {!isTeacher && <button type="button" className={secondaryButton + " self-end"} aria-pressed={showDueOnly} onClick={() => setShowDueOnly((current) => !current)}>{showDueOnly ? t("vocabularyUi.showAllWords") : t("vocabularyUi.dueReviewsOnly")}</button>}
            </div>
            <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {orderedFilteredEntries.map((entry) => {
                const progressItem = progressByEntryId.get(entry.id);
                return (
                  <article key={entry.id} className="flex flex-col rounded-xl border border-slate-200 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="break-words text-lg font-semibold text-slate-950">{entry.word}</h3>
                        {entry.partOfSpeech && <p className="mt-0.5 text-xs text-slate-500">{entry.partOfSpeech}</p>}
                      </div>
                      <span className={"shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold " + (entry.status === "published" ? "bg-emerald-50 text-emerald-800" : entry.status === "draft" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-600")}>{t("vocabularyUi.entryStatus_" + entry.status)}</span>
                    </div>
                    <p className="mt-3 line-clamp-3 text-sm leading-6 text-slate-700">{entry.definition}</p>
                    {entry.translation && <p className="mt-2 text-sm text-slate-600"><span className="font-medium">{t("vocabularyUi.translation")}:</span> {entry.translation}</p>}
                    {entry.wordForms.length > 0 && <p className="mt-2 text-sm text-slate-600"><span className="font-medium">{t("vocabularyUi.wordForms")}:</span> {entry.wordForms.join(", ")}</p>}
                    {entry.synonyms.length > 0 && <p className="mt-2 text-sm text-slate-600"><span className="font-medium">{t("vocabularyUi.synonyms")}:</span> {entry.synonyms.join(", ")}</p>}
                    {entry.antonyms.length > 0 && <p className="mt-2 text-sm text-slate-600"><span className="font-medium">{t("vocabularyUi.antonyms")}:</span> {entry.antonyms.join(", ")}</p>}
                    {entry.topic && <p className="mt-2 text-xs text-slate-500">{t("vocabularyUi.topic")}: {entry.topic}</p>}
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
                      {isTeacher ? (
                        <div className="flex flex-wrap gap-2"><button type="button" className={secondaryButton} onClick={() => openDetails(entry.id)}>{t("vocabularyUi.translationsAndExamples")}</button><button type="button" className={secondaryButton} onClick={() => editEntry(entry)}>{t("vocabularyUi.edit")}</button>{entry.status !== "archived" && <button type="button" className={secondaryButton} disabled={saveMutation.isPending} onClick={() => archiveEntry(entry)}>{t("vocabularyUi.archive")}</button>}</div>
                      ) : (
                        <>
                          <span className={"rounded-full px-2.5 py-1 text-xs font-semibold " + (progressItem?.status === "known" ? "bg-emerald-50 text-emerald-800" : progressItem?.status === "learning" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-600")}>{statusLabel(progressItem?.status, t)}</span>
                          <div className="flex flex-wrap gap-2"><button type="button" className={primaryButton} onClick={() => { setPracticeEntryId(entry.id); setAnswerRevealed(false); }}>{t("vocabularyUi.practice")}</button><button type="button" className={secondaryButton} onClick={() => openDetails(entry.id)}>{t("vocabularyUi.translationsAndExamples")}</button></div>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
              {!filteredEntries.length && <div className="rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-500 md:col-span-2 xl:col-span-3">{entries.length ? t("vocabularyUi.noVocabularyMatches") : isTeacher ? t("vocabularyUi.noEntriesYet") : t("vocabularyUi.noPublishedVocabulary")}</div>}
              {filteredEntries.length > 0 && !orderedFilteredEntries.length && <div className="rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-500 md:col-span-2 xl:col-span-3">{t("vocabularyUi.noWordsDue")}</div>}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export default LearningVocabularyPage;
