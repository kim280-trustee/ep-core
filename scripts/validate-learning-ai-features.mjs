import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const read = (path) => readFile(resolve(process.cwd(), path), "utf8");
const [
  teacherFunction,
  studentFunction,
  teacherPage,
  studentPage,
  teacherQuota,
  studentQuota,
  pilotQuota,
] = await Promise.all([
  read("supabase/functions/generate-teaching-material/index.ts"),
  read("supabase/functions/learning-student-ai-coach/index.ts"),
  read("src/features/learning-teacher/pages/TeacherAIAssistantPage.tsx"),
  read("src/features/learning-dashboard/pages/LearningAICoachPage.tsx"),
  read("supabase/migrations/20261018020000_learning_ai_usage_limits.sql"),
  read("supabase/migrations/20261018030000_learning_student_ai_coach.sql"),
  read("supabase/migrations/20261226110000_set_learning_ai_pilot_quotas.sql"),
]);

for (const [name, source, flag] of [
  ["Teacher AI", teacherFunction, "AI_TEACHER_ASSISTANT_DISABLED"],
  ["Student AI Coach", studentFunction, "AI_STUDENT_COACH_DISABLED"],
]) {
  assert.match(source, /ctx\.supabase\.auth\.getUser\(\)/, name + " must verify the authenticated user.");
  assert.ok(source.includes(flag), name + " must retain its deployment kill switch.");
  assert.ok(source.includes('=== "true"'), name + " must be enabled by default unless explicitly paused.");
  assert.ok(!source.includes('!== "false"'), name + " must not be disabled merely because the kill switch is unset.");
  assert.match(source, /max_output_tokens|max_tokens/, name + " must cap generated output.");
}
assert.match(teacherFunction, /AI_TEACHER_ASSISTANT_PROVIDER/, "Teacher AI must support provider selection.");
assert.match(teacherFunction, /CLOUDFLARE_API_TOKEN/, "Teacher AI must use a server-side Cloudflare token.");
assert.match(teacherFunction, /CLOUDFLARE_ACCOUNT_ID/, "Teacher AI must require the Cloudflare account identifier.");
assert.match(teacherFunction, /api\.cloudflare\.com\/client\/v4\/accounts\//, "Teacher AI must call Cloudflare Workers AI server-side.");
assert.match(teacherFunction, /@cf\/google\/gemma-4-26b-a4b-it/, "Teacher AI must default to the pilot model.");
assert.match(teacherFunction, /store:\s*false/, "Optional OpenAI fallback must not store responses.");
assert.match(studentFunction, /AI_STUDENT_COACH_PROVIDER/, "Student AI must allow central provider selection.");
assert.match(studentFunction, /CLOUDFLARE_API_TOKEN/, "Student AI must support a server-side Cloudflare token.");
assert.match(studentFunction, /CLOUDFLARE_ACCOUNT_ID/, "Student AI must require the Cloudflare account identifier.");
assert.match(studentFunction, /api\.cloudflare\.com\/client\/v4\/accounts\//, "Student AI must call Cloudflare's account-scoped API.");
assert.match(studentFunction, /@cf\/google\/gemma-4-26b-a4b-it/, "Student AI must have a supported Cloudflare model default.");
assert.match(studentFunction, /if \(!provider\)/, "Student AI must fail closed until a provider is explicitly configured.");
assert.match(studentFunction, /containsPersonalData\(question\)/, "Student AI must reject common direct identifiers in learner questions.");
assert.match(studentFunction, /redactPersonalData\(JSON\.stringify\(version\.body/, "Student AI must redact common direct identifiers from published lesson context.");
assert.match(studentFunction, /Deno\.env\.get\("GROQ_API_KEY"\)/, "Student AI must read the Groq key only server-side.");
assert.match(studentFunction, /https:\/\/api\.groq\.com\/openai\/v1\/chat\/completions/, "Student AI must support Groq's OpenAI-compatible endpoint.");
assert.match(studentFunction, /Deno\.env\.get\("OPENAI_API_KEY"\)/, "Student AI must retain OpenAI as an alternative provider.");

assert.match(teacherFunction, /reserve_learning_ai_generation/, "Teacher AI must reserve a server-enforced quota.");
assert.match(teacherFunction, /STUDENT_IDENTIFIER_PATTERNS\.some/, "Teacher AI must reject common direct identifiers in marking responses.");
assert.match(teacherFunction, /ALLOWED_FORMATS/, "Teacher AI must validate supported output formats.");
assert.match(teacherFunction, /requiresTeacherReview:\s*true/, "Teacher AI output must remain a review-required draft.");
assert.match(teacherPage, /createVersion\(/, "Teacher AI must save generated content as a versioned draft.");
assert.match(teacherPage, /requiresTeacherReview:\s*true/, "Saved AI content must be marked for teacher review.");
assert.match(teacherPage, /\/teacher\/content\//, "Teachers must be able to reopen saved AI content in the content editor.");

assert.match(studentFunction, /reserve_learning_student_ai_coach/, "Student AI Coach must reserve a student-scoped quota.");
assert.match(studentFunction, /\.eq\("status", "published"\)/, "Student AI Coach must only read published content.");
assert.match(studentFunction, /clearly labelled English and Thai sections/, "Bilingual coaching must return distinct language sections.");
assert.match(studentPage, /SpeechRecognition|webkitSpeechRecognition/, "Student AI Coach must retain browser speech input.");
assert.match(studentPage, /speechSynthesis\.speak/, "Student AI Coach must retain browser read-aloud.");
assert.match(studentPage, /en-US[\s\S]*th-TH/, "Student AI Coach must offer English and Thai speech options.");

assert.match(pilotQuota, /v_limit constant integer := 20/, "Teacher AI must enforce 20 generations per rolling 24 hours.");
assert.match(pilotQuota, /pg_advisory_xact_lock/, "AI quota reservations must serialize concurrent requests.");
assert.match(pilotQuota, /v_limit constant integer := 8/, "Student AI Coach must enforce 8 responses per rolling 24 hours.");
assert.match(pilotQuota, /pg_advisory_xact_lock/, "Student AI quota reservations must serialize concurrent requests.");
assert.match(teacherQuota, /revoke all on public\.learning_ai_generation_usage from anon, authenticated/i, "Teacher AI usage metadata must not be directly readable by clients.");
assert.match(studentQuota, /revoke all on public\.learning_student_ai_coach_usage from anon, authenticated/i, "Student AI usage metadata must not be directly readable by clients.");

console.log("PASS: AI enablement defaults, server-side secrets, authentication, quotas, privacy, teacher draft lifecycle, published lesson access, bilingual output and student speech features.");
