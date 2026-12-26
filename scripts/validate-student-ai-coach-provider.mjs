import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const read = (path) => readFile(resolve(process.cwd(), path), "utf8");
const [studentFunction, studentPage, quotaMigration, initialQuotaMigration] = await Promise.all([
  read("supabase/functions/learning-student-ai-coach/index.ts"),
  read("src/features/learning-dashboard/pages/LearningAICoachPage.tsx"),
  read("supabase/migrations/20261223100000_increase_student_ai_coach_quota_to_8.sql"),
  read("supabase/migrations/20261018030000_learning_student_ai_coach.sql"),
]);

assert.match(studentFunction, /withSupabase\(\{ auth: "user" \}/, "Student AI must require an authenticated E&P user.");
assert.match(studentFunction, /AI_STUDENT_COACH_DISABLED.*=== "true"/s, "Student AI must retain its explicit server-side kill switch.");
assert.match(studentFunction, /AI_STUDENT_COACH_PROVIDER/, "Provider selection must be server-side and explicit.");
assert.match(studentFunction, /CLOUDFLARE_ACCOUNT_ID/, "Cloudflare account ID must be read server-side.");
assert.match(studentFunction, /CLOUDFLARE_API_TOKEN/, "Cloudflare token must be read server-side.");
assert.match(studentFunction, /@cf\/google\/gemma-4-26b-a4b-it/, "Gemma 4 26B A4B must be the Cloudflare default.");
assert.match(studentFunction, /api\.cloudflare\.com\/client\/v4\/accounts\//, "Cloudflare requests must use the account-scoped API.");
assert.match(studentFunction, /max_tokens: 1000/, "Provider output must be capped.");
assert.match(studentFunction, /choices\?\.\[0\]\?\.message\?\.content/, "Cloudflare chat-completion responses must be parsed.");
assert.match(studentFunction, /containsPersonalData\(question\)/, "Common direct identifiers in student questions must be rejected.");
assert.match(studentFunction, /redactPersonalData\(JSON\.stringify\(version\.body/, "Common direct identifiers in published lesson context must be redacted.");
assert.match(studentFunction, /\.eq\("status", "published"\)/, "Only published lesson content may be sent.");
assert.match(studentFunction, /reserve_learning_student_ai_coach/, "Student-scoped quota reservation must remain enforced.");
assert.match(studentFunction, /console\.error\("Student AI coach provider error", provider, response\.status\)/, "Provider failures must log status only, not response bodies.");
assert.doesNotMatch(studentFunction, /console\.error\([^\n]*(?:question|referenceMaterial|providerPayload)/, "Student prompt content must not be logged.");
assert.match(studentPage, /SpeechRecognition|webkitSpeechRecognition/, "Speech input must remain available.");
assert.match(studentPage, /speechSynthesis\.speak/, "Read-aloud must remain available.");
assert.match(studentPage, /en-US[\s\S]*th-TH/, "English and Thai speech options must remain available.");
assert.match(quotaMigration, /v_limit constant integer := 8/, "Student AI must enforce eight responses per rolling 24 hours.");
assert.match(quotaMigration, /pg_advisory_xact_lock/, "Concurrent quota reservations must be serialized.");
assert.match(initialQuotaMigration, /revoke all on public\.learning_student_ai_coach_usage from anon, authenticated/i, "Usage metadata must remain inaccessible to client roles.");

console.log("PASS: Student AI provider, Cloudflare credentials, authentication, published-only context, privacy safeguards, quotas, bilingual speech and response limits.");
