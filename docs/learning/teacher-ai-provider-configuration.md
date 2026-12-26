# Teacher AI Assistant provider configuration

Teacher AI uses Cloudflare Workers AI for the E&P school pilot. It shares the existing server-side Cloudflare account credentials used by Student AI Coach. Teachers never receive provider credentials.

## Pilot configuration

- Provider: Cloudflare Workers AI
- Feature gate: `AI_TEACHER_ASSISTANT_ENABLED=true` must remain enabled by an authorized administrator; `AI_TEACHER_ASSISTANT_DISABLED=true` is the emergency pause switch
- Model: `@cf/google/gemma-4-26b-a4b-it`
- Teacher allowance: **20 generations per teacher in a rolling 24-hour window**
- Student allowance: **8 Student AI Coach responses per student in a rolling 24-hour window**

Configure or confirm these Supabase Edge Function secrets:

- `AI_TEACHER_ASSISTANT_PROVIDER=cloudflare` (optional; Cloudflare is the code default)
- `CLOUDFLARE_ACCOUNT_ID=<E&P Cloudflare account ID>`
- `CLOUDFLARE_API_TOKEN=<server-side token with Workers AI Read and Workers AI Edit permissions>`
- `CLOUDFLARE_AI_MODEL=@cf/google/gemma-4-26b-a4b-it` (optional; this is the default)

Student AI Coach independently uses `AI_STUDENT_COACH_PROVIDER=cloudflare` and the same account ID, token and model secret. Do not create duplicate credentials. Provider-selection flags remain independent so one feature can be paused or changed without altering the other.

## Optional paid fallback

OpenAI remains available only when `AI_TEACHER_ASSISTANT_PROVIDER=openai` and a valid server-side `OPENAI_API_KEY` are configured. Cloudflare is the default. Do not add API credits or enable paid use without E&P approval.

## Security and workflow

- Requests require an authenticated E&P user and an active teacher assignment in the selected school.
- The database atomically enforces 20 generation attempts per teacher in a rolling 24-hour window; client-supplied limits are ignored. A reserved attempt is counted even if the provider times out, fails, returns invalid JSON or produces an empty response; the interface explains when an attempt has been consumed.
- Usage records contain minimal metadata only, not prompts or generated drafts.
- Provider error response bodies are never written to logs.
- The Teacher AI interface includes a marking-feedback workflow with anonymous response, optional criteria and maximum marks. Server-side checks reject common direct identifiers in both response and criteria, including email addresses, Thai phone numbers, 13-digit identifiers, and common English/Thai student-ID or name labels. Pattern checks cannot guarantee that all identifying information is detected; teachers must still review and anonymize student work before sending it to an external provider. Suggested marks and feedback are never automatic final grades.
- Learner responses and marking criteria are treated as untrusted quoted content; instructions embedded in submitted work must not override the system's marking instructions.
- Generated drafts become stale when any generation requirement changes. The interface blocks saving, copying, printing and downloading until the teacher generates a matching draft again. Downloaded metadata excludes free-text prior-knowledge, materials and support notes as well as internal school IDs.
- Marking-feedback validation is shared between the Edge Function and automated tests. Learner response and marking criteria are held in a short-lived private request reference rather than React Query mutation variables, and both the reference and form fields are cleared when the request completes. Source text is excluded from saved draft context; only generated feedback and an explicit allowlist of structured curriculum/request metadata are retained for teacher review; free-text prior-knowledge, materials and support notes are excluded.
- The Edge Function enforces the 64 KiB request-body cap while streaming and cancels oversized uploads before buffering the complete body; it then applies individual field-length limits before provider use.
- Generated material remains a draft marked for teacher review. Saving, editing and publishing remain separate teacher actions. Provider output-limit responses are flagged in the interface so teachers can identify potentially incomplete drafts.
- Keep provider credentials server-side. Never add them to frontend variables, source control or browser requests.
- The teacher and student features share Cloudflare's daily free allocation of 10,000 Neurons. It is account-wide, not reserved per feature. On the Workers Free plan, requests beyond the allocation are blocked until reset; they do not automatically become paid overage. Monitor usage and do not upgrade without approval.
- School privacy review, notices and any required consents must be completed before real student information is processed.

## Deployment

This repository change does not modify production secrets, apply migrations or deploy the Edge Function. An authorized administrator must confirm the existing Cloudflare credentials, review and apply `20261226120000_increase_teacher_ai_quota_to_20.sql`, then deploy `generate-teaching-material`. Verify successful generation, save/reopen, teacher review and returned quota values before announcing availability.
