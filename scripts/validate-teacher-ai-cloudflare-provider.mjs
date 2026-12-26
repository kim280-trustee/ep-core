import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { extractTeacherAiOutput, normalizeBeginnerIntroductionLessonPlan, validateMarkingFeedback } from "../supabase/functions/_shared/teacher-ai-validation.mjs";

const read = (path) => readFile(resolve(process.cwd(), path), "utf8");

const faultyBeginnerIntroductionOutput = [
  "1. Warm-up: Name Toss (5 minutes)",
  '• Teacher Action: Model the introduction: "Hello, my name is [Name]. I am [Name]."',
  "• My name is - .",
  "• I am -  years old.",
  "• I am - . (Nationality)",
  "• My hobby is - . (e.g., playing football / reading)",
  "[Pack 1: Supported]",
  "• I am - . (Thai / English)",
  "[Pack 2: Core]",
  "• My name is - .",
  "[Pack 3: Stretch]",
  "• My favorite color is - .",
].join("\n");
const repairedBeginnerIntroductionOutput = normalizeBeginnerIntroductionLessonPlan(faultyBeginnerIntroductionOutput);
assert.match(repairedBeginnerIntroductionOutput, /Hello, my name is \[Name\]\. I am \[Age\] years old\./, "The warm-up model must ask learners for their age, not repeat their name.");
assert.match(repairedBeginnerIntroductionOutput, /My name is - __________\./, "Name frames must contain a visible answer line.");
assert.match(repairedBeginnerIntroductionOutput, /I am - __________ years old\./, "Age frames must retain the years-old suffix and contain a visible answer line.");
assert.match(repairedBeginnerIntroductionOutput, /I am - __________\. \(Write your own nationality\.\)/, "Nationality frames must ask for the learner's own nationality.");
assert.doesNotMatch(repairedBeginnerIntroductionOutput, /Thai \/ English/i, "Nationality must not be offered as interchangeable choices.");
assert.match(repairedBeginnerIntroductionOutput, /My hobby is - __________\. \(e\.g\., playing football \/ reading\)/, "Hobby frames must retain their examples and provide an answer line.");
assert.match(repairedBeginnerIntroductionOutput, /My favorite color is - __________\./, "Stretch frames must also contain visible answer lines.");
assert.equal(normalizeBeginnerIntroductionLessonPlan(repairedBeginnerIntroductionOutput), repairedBeginnerIntroductionOutput, "Output normalization must be idempotent.");
const flattenedBeginnerIntroductionOutput = "Lesson Plan: Introducing Yourself Subject: English Grade Level: M1 (Beginner) 2. Presentation: Sentence Building • My name is - . • I am - years old. • I am - . (Nationality) • My hobby is - . (e.g., playing football) Pack 1: Supported (Words: Thai / 12 / Somchai / reading) 1. My name is - . 2. I am - years old. 3. I am - . (Thai / English) 4. My hobby is - .";
const repairedFlattenedOutput = normalizeBeginnerIntroductionLessonPlan(flattenedBeginnerIntroductionOutput);
assert.match(repairedFlattenedOutput, /My name is - __________/, "Flattened name frames must receive a visible answer line.");
assert.match(repairedFlattenedOutput, /I am - __________ years old/, "Flattened age frames must retain the years-old suffix.");
assert.match(repairedFlattenedOutput, /I am - __________\. \(Write your own nationality\.\)/, "Flattened nationality frames must request the learner's own nationality.");
assert.doesNotMatch(repairedFlattenedOutput, /Thai \/ English/i, "Flattened nationality choices must be removed.");
assert.match(repairedFlattenedOutput, /Words: 12 \/ Somchai \/ reading\. Write your own nationality\./i, "The supported word bank must not preselect a nationality.");
assert.match(repairedFlattenedOutput, /My hobby is - __________/, "Flattened hobby frames must receive a visible answer line.");
assert.equal(normalizeBeginnerIntroductionLessonPlan(repairedFlattenedOutput), repairedFlattenedOutput, "Flattened output normalization must be idempotent.");
assert.equal(normalizeBeginnerIntroductionLessonPlan("A worksheet with a blank: - ."), "A worksheet with a blank: - .", "Unrelated material must remain unchanged.");


assert.equal(validateMarkingFeedback({ format: "lesson", studentResponse: "", markingCriteria: "", maxMarks: 0 }), null, "Non-marking formats must not require marking fields.");
assert.equal(extractTeacherAiOutput("cloudflare", { choices: [{ message: { content: "  generated draft  " } }] }), "generated draft", "Cloudflare chat-completion text must be parsed and trimmed.");
assert.equal(extractTeacherAiOutput("cloudflare", { choices: [{ message: { content: null } }] }), "", "Missing Cloudflare text must return an empty draft.");
assert.equal(extractTeacherAiOutput("openai", { output: [{ type: "reasoning" }, { type: "message", content: [{ type: "output_text", text: "first" }, { type: "refusal", text: "ignored" }] }, { type: "message", content: [{ type: "output_text", text: "second" }] }] }), "first\nsecond", "OpenAI Responses output text must be combined without exposing non-text items.");
assert.equal(extractTeacherAiOutput("unsupported", {}), "", "Unsupported providers must not produce output.");
assert.equal(validateMarkingFeedback({ format: "marking_feedback", studentResponse: "A learner answer", markingCriteria: "", maxMarks: 10 }), null, "An anonymized response and valid maximum must pass.");
assert.ok(validateMarkingFeedback({ format: "marking_feedback", studentResponse: "", markingCriteria: "", maxMarks: 10 }), "Marking feedback must require a learner response.");
assert.ok(validateMarkingFeedback({ format: "marking_feedback", studentResponse: "A learner answer", markingCriteria: "", maxMarks: 10.5 }), "Fractional maximum marks must be rejected.");
assert.ok(validateMarkingFeedback({ format: "marking_feedback", studentResponse: "A learner answer", markingCriteria: "", maxMarks: 101 }), "Maximum marks above 100 must be rejected.");
assert.ok(validateMarkingFeedback({ format: "marking_feedback", studentResponse: "Contact me at learner@example.com", markingCriteria: "", maxMarks: 10 }), "Email addresses must be rejected.");
assert.ok(validateMarkingFeedback({ format: "marking_feedback", studentResponse: "Call 0812345678", markingCriteria: "", maxMarks: 10 }), "Thai phone numbers must be rejected.");
assert.ok(validateMarkingFeedback({ format: "marking_feedback", studentResponse: "National number 1234567890123", markingCriteria: "", maxMarks: 10 }), "Thirteen-digit national identifiers must be rejected.");
assert.ok(validateMarkingFeedback({ format: "marking_feedback", studentResponse: "Student ID: M1-1234", markingCriteria: "", maxMarks: 10 }), "Explicit student identifiers must be rejected.");
assert.ok(validateMarkingFeedback({ format: "marking_feedback", studentResponse: "A learner answer", markingCriteria: "Teacher contact: staff@example.com", maxMarks: 10 }), "Identifiers in marking criteria must also be rejected.");
assert.ok(validateMarkingFeedback({ format: "marking_feedback", studentResponse: "ชื่อ-นามสกุล: สมชาย ใจดี", markingCriteria: "", maxMarks: 10 }), "Thai learner-name labels must be rejected.");
assert.ok(validateMarkingFeedback({ format: "marking_feedback", studentResponse: "รหัสนักเรียน: M1-1234", markingCriteria: "", maxMarks: 10 }), "Thai student-ID labels must be rejected.");
assert.ok(validateMarkingFeedback({ format: "marking_feedback", studentResponse: "   ", markingCriteria: "", maxMarks: 10 }), "Whitespace-only learner responses must be rejected.");
const [teacherFunction, teacherPage, quotaMigration, initialQuotaMigration, teacherValidation] = await Promise.all([
  read("supabase/functions/generate-teaching-material/index.ts"),
  read("src/features/learning-teacher/pages/TeacherAIAssistantPage.tsx"),
  read("supabase/migrations/20261226120000_increase_teacher_ai_quota_to_20.sql"),
  read("supabase/migrations/20261018020000_learning_ai_usage_limits.sql"),
  read("supabase/functions/_shared/teacher-ai-validation.mjs"),
]);

assert.ok(teacherFunction.includes('withSupabase({ auth: "user" }'), "Teacher AI must require an authenticated E&P user.");
assert.ok(teacherFunction.includes('AI_TEACHER_ASSISTANT_ENABLED') && teacherFunction.includes('!== "true"') && teacherFunction.includes('code: "TEACHER_AI_DISABLED"'), "Teacher AI must preserve the administrator-controlled enable gate and return a stable error code.");
assert.ok(teacherFunction.includes('AI_TEACHER_ASSISTANT_DISABLED') && teacherFunction.includes('=== "true"'), "Teacher AI must retain its emergency pause.");
assert.ok(teacherFunction.includes('AbortSignal.timeout(45_000)'), "Provider requests must have a bounded timeout.");
assert.ok(teacherFunction.includes("req.body?.getReader()") && teacherFunction.includes("bodyBytes > 64 * 1024") && teacherFunction.includes("await reader.cancel()"), "Oversized request bodies must be rejected during streaming before the full body is buffered.");
assert.ok(teacherFunction.includes("if (!reader)") && teacherFunction.includes("A JSON request body is required."), "Requests without a body must return a controlled client error.");
assert.ok(teacherFunction.includes('Your attempt has been counted') && teacherFunction.includes("quotaReserved = true") && teacherFunction.includes("usage: reservedUsage"), "Every failure after quota reservation must explain the consumed attempt and return updated quota usage.");
assert.ok(teacherFunction.includes('AI_TEACHER_ASSISTANT_PROVIDER'), "Teacher AI provider selection must remain server-side.");
assert.ok(teacherFunction.includes('Deno.env.get("CLOUDFLARE_ACCOUNT_ID")'), "Teacher AI must read the Cloudflare account ID server-side.");
assert.ok(teacherFunction.includes('Deno.env.get("CLOUDFLARE_API_TOKEN")'), "Teacher AI must read the Cloudflare token server-side.");
assert.ok(teacherFunction.includes('configuredApiKey?.trim() || null') && teacherFunction.includes('Deno.env.get("CLOUDFLARE_ACCOUNT_ID")?.trim() || null'), "Provider credentials must be trimmed and blank values rejected.");
assert.ok(teacherFunction.includes('@cf/google/gemma-4-26b-a4b-it'), "Teacher AI must default to the free-tier Gemma model.");
assert.ok(teacherFunction.includes('https://api.cloudflare.com/client/v4/accounts/'), "Teacher AI must call the account-scoped Cloudflare endpoint.");
assert.ok(teacherFunction.includes('chat_template_kwargs: { enable_thinking: false }'), "Teacher AI must disable model reasoning traces.");
assert.ok(teacherFunction.includes("extractTeacherAiOutput"), "Teacher AI must use the tested Cloudflare/OpenAI response parser.");
assert.ok(teacherFunction.includes("LESSON PLAN OUTPUT CONTRACT") && teacherFunction.includes("Do not append or include a separate quiz") && teacherFunction.includes("stage durations add up exactly"), "Lesson plans must be duration-bounded and must not contain a separate examination.");
assert.ok(teacherFunction.includes("one brief formative check") && teacherFunction.includes("Do not use Markdown tables") && teacherFunction.includes("never write LaTeX, math delimiters"), "Lesson plans must include only an in-lesson formative check and use clean, readable formatting.");
assert.ok(teacherFunction.includes("normalizeBeginnerIntroductionLessonPlan(outputText)") && teacherFunction.includes("difficulty === \"beginner\""), "Beginner introduction output must be normalized server-side before it reaches the teacher.");
assert.ok(teacherValidation.includes("export function normalizeBeginnerIntroductionLessonPlan"), "The deterministic beginner-introduction output normalizer must be shared and testable.");
assert.ok(teacherFunction.includes("spaced dash after each starter") && teacherFunction.includes("My name is - __________.") && teacherFunction.includes("exit-ticket sentence frames"), "Beginner personal-introduction sentence frames must include dash separators and answer lines.");
assert.ok(teacherFunction.includes("do not assume every learner is 12") && teacherFunction.includes("do not present nationalities as interchangeable choices") && teacherFunction.includes("My hobby is play football"), "Personal-introduction guidance must support flexible ages, accurate nationality statements and correct hobby grammar.");
assert.ok(teacherFunction.includes("teacher observation check of each learner speaking") && teacherFunction.includes("at least five connected sentences") && teacherFunction.includes("Your Turn instruction"), "Personal-introduction pair work and stretch tasks must include oral observation and a complete writing extension.");
assert.ok(teacherFunction.includes('format === "exam" ? [') && teacherFunction.includes("Exam question count:"), "Exam-specific instructions and settings must be isolated to examination requests.");
assert.ok(teacherFunction.includes('format === "lesson_plan" ? 2600'), "Lesson plans must have sufficient bounded output space to complete the timed plan.");
assert.ok(teacherFunction.includes("outputTruncated") && teacherFunction.includes("truncated: outputTruncated") && teacherPage.includes("generate.data.truncated") && teacherPage.includes("teacherAI.truncatedNotice"), "Truncated provider output must be flagged for teacher review.");
assert.ok(teacherFunction.includes("validateMarkingFeedback") && teacherFunction.includes("markingValidationError"), "Marking feedback must use the shared tested validation helper.");
assert.ok(teacherFunction.includes('reserve_learning_ai_generation'), "Teacher AI must reserve usage server-side.");
assert.ok(teacherFunction.includes('requiresTeacherReview: true'), "Generated material must remain a teacher-reviewed draft.");
assert.ok(teacherFunction.includes('console.error("AI material generation provider error", provider, response.status)') && teacherFunction.includes('console.error("AI material generation request failed")'), "Provider errors must not log response bodies.");
assert.ok(teacherPage.includes('createVersion('), "Teacher AI must save generated content as a versioned draft.");
assert.ok(teacherPage.includes('requiresTeacherReview: true'), "Saved AI content must require teacher review.");
assert.ok(teacherPage.includes('/teacher/content/'), "Teachers must be able to reopen saved AI content.");
assert.ok(teacherPage.includes("currentUsage.usedLast24Hours") && teacherPage.includes("currentUsage.remainingRequests") && teacherPage.includes("currentUsage.resetAt") && teacherPage.includes("setQuotaUsage(details.usage)"), "Teachers must see rolling 24-hour remaining generations and reset time after successful and failed requests.");
assert.ok(teacherPage.includes("generate.isError && currentUsage") && !teacherPage.includes("school: { organizationId:"), "Failed generations must retain visible quota details, and downloadable context must not expose internal school IDs.");
assert.ok(teacherPage.includes('details?.code === "TEACHER_AI_QUOTA_EXCEEDED"') && teacherPage.includes('t("teacherAI.quotaReached")') && teacherPage.includes('t("teacherAI.providerError")'), "Teacher AI provider and quota errors must be localized in the selected portal language.");
assert.ok(teacherPage.includes("throw new Error(localizedError || t(\"teacherAI.generateError\"))") && !teacherPage.includes("localizedError || details?.error || error.message"), "Unrecognized server and transport errors must use the selected language instead of raw backend text.");
assert.ok(teacherPage.includes('"marking_feedback"') && teacherPage.includes('studentResponse: privateMarkingInput?.studentResponse'), "Teacher UI must submit marking source text only from its short-lived private ref.");
assert.ok(teacherPage.includes('markingCriteria: privateMarkingInput?.markingCriteria') && teacherPage.includes('maxMarks: Number(maxMarks)'), "Teacher UI must submit optional marking criteria and maximum marks.");
assert.ok(teacherPage.includes("markingInputRef.current = null") && teacherPage.includes("const safeDraftContext = {") && !teacherPage.includes("studentResponse: request.studentResponse") && !teacherPage.includes("markingCriteria: request.markingCriteria"), "Learner source text must be cleared after the request and excluded from saved mutation context.");
assert.ok(teacherPage.includes('teacherAI.markingPrivacy') && teacherPage.includes('teacherAI.studentResponse'), "Teacher UI must show the anonymization warning and response field.");
assert.ok(teacherPage.includes("aiDraftContext: safeDraftContext") && teacherPage.includes("const safeDraftContext = {") && !teacherPage.includes("priorKnowledge: request.priorKnowledge") && !teacherPage.includes("teacherNeeds: request.teacherNeeds"), "Saved drafts must retain only allowlisted structured metadata, excluding learner work and free-text support notes.");
assert.ok(teacherPage.includes("request.organizationId !== organizationId"), "A generated draft must not be saved into a different selected school.");
assert.ok(teacherPage.includes("generatedRequest[key] === currentFormRequest[key]") && teacherPage.includes("disabled={!draftMatchesCurrentRequest ||") && teacherPage.includes('t("teacherAI.draftOutOfDate")'), "A generated draft must be regenerated before saving when any generation input changes.");
assert.ok(teacherPage.includes("disabled={!draftMatchesCurrentRequest}") && teacherPage.includes("!generate.data?.draft || !draftMatchesCurrentRequest"), "Copy, export and print actions must be unavailable for a stale generated draft.");
assert.ok(teacherPage.includes('setCopyMessage("");') && teacherPage.includes("disabled:cursor-not-allowed disabled:opacity-50"), "Starting a new generation must clear stale action feedback and visually disable stale-draft actions.");
assert.ok(teacherPage.includes("markingSourceChanged") && teacherPage.includes("setMarkingSourceChanged(true)"), "Changing marking-feedback source text after generation must invalidate the existing draft without retaining learner text.");
assert.ok(!teacherPage.includes("priorKnowledge: request?.priorKnowledge") && !teacherPage.includes("availableMaterials: request?.availableMaterials") && !teacherPage.includes("teacherNeeds: request?.teacherNeeds"), "Downloadable metadata must exclude free-text teacher notes that may contain sensitive learner details.");
assert.ok(teacherPage.includes("generatedRequest?.format ?? format"), "Exports must use the format that generated the current draft.");
assert.ok(teacherPage.includes("function cleanTeacherAiDraft(input: string): string"), "Generated Teacher AI content must pass through the shared page-level document cleaner.");
assert.ok(teacherPage.includes("#{1,6}") && teacherPage.includes("(.*?)"), "Document cleaner must remove Markdown heading and bold markers.");
assert.ok(teacherPage.includes("[#*|]") && teacherPage.includes("<br"), "Document cleaner must remove escaped Markdown markers and raw HTML line breaks.");
assert.ok(teacherPage.includes("rightarrow") && teacherPage.includes("________") && teacherPage.includes("replace(/\\\\{2,}/g"), "Document cleaner must convert LaTeX arrows and repeated backslash placeholders into readable text.");
assert.ok(teacherFunction.includes("never write LaTeX, math delimiters, backslash commands") && teacherFunction.includes("fill-in spaces as a short underline"), "Lesson plan instructions must prohibit LaTeX and backslash placeholders.");
assert.ok(teacherPage.includes("cleanTeacherAiDraft(generate.data.draft)") && teacherPage.includes("cleanTeacherAiDraft(generate.data.draft),") && teacherPage.includes("escapeHtml(cleanTeacherAiDraft(generate.data.draft))"), "Generated preview and all copy/export outputs must use cleaned content.");
assert.ok(teacherPage.includes("draft: cleanTeacherAiDraft(generate.data.draft)"), "Saved content-library drafts must use cleaned content.");

assert.ok(teacherPage.includes("Number(durationMinutes) > 240") && teacherPage.includes("Number(questionCount) > 80") && teacherPage.includes("Number(totalMarks) > 300") && teacherPage.includes("Number(examDurationMinutes) > 240"), "The UI must prevent invalid lesson and examination settings before consuming a generation.");
assert.ok(teacherValidation.includes("!Number.isInteger(maxMarks)") && teacherValidation.includes("maxMarks < 1") && teacherFunction.includes("validateMarkingFeedback"), "Marking maximum must be a positive whole number enforced server-side.");
assert.ok(quotaMigration.includes('v_limit constant integer := 20'), "Teachers must receive 20 generations per rolling 24 hours.");
assert.ok(quotaMigration.includes('pg_advisory_xact_lock'), "Concurrent teacher quota reservations must be serialized.");
assert.ok(quotaMigration.includes('auth.uid()'), "Quota reservations must require an authenticated user.");
assert.ok(quotaMigration.includes("cm.membership_type = 'teacher'") && quotaMigration.includes("cm.status = 'active'"), "Quota reservations must require active teacher membership.");
assert.ok(quotaMigration.includes("u.created_at >= now() - interval '24 hours'"), "Quota must use a rolling 24-hour window.");
assert.ok(quotaMigration.includes('cm.organization_id = p_organization_id'), "Teacher membership must be checked against the requested school.");
assert.ok(quotaMigration.includes('o.tenant_id = v_tenant_id'), "Quota reservations must remain tenant-scoped.");
assert.ok(quotaMigration.includes('revoke all on function public.reserve_learning_ai_generation(uuid, text) from public, anon'), "Quota RPC must not be executable by anonymous/public roles.");
assert.ok(initialQuotaMigration.includes('revoke all on public.learning_ai_generation_usage from anon, authenticated'), "Usage metadata must remain inaccessible to client roles.");

console.log("PASS: Teacher AI provider, direct marking-feedback validation, privacy safeguards, server-side quota, school scoping, draft review, save/reopen and export integrity.");
