# Teacher AI Assistant provider configuration

Teacher AI uses Cloudflare Workers AI for the E&P school pilot. It shares the existing server-side Cloudflare account credentials used by Student AI Coach. Teachers do not receive provider credentials.

## Default pilot provider

- Provider: Cloudflare Workers AI
- Model: `@cf/google/gemma-4-26b-a4b-it`
- Endpoint: account-scoped Cloudflare Workers AI chat completions
- Teacher allowance: 20 generations per teacher in a rolling 24-hour window
- Student allowance: 8 Student AI Coach responses per student in a rolling 24-hour window

Configure these Supabase Edge Function secrets:

- `AI_TEACHER_ASSISTANT_PROVIDER=cloudflare` (optional; Cloudflare is the code default)
- `CLOUDFLARE_ACCOUNT_ID=<E&P Cloudflare account ID>`
- `CLOUDFLARE_API_TOKEN=<server-side token with Workers AI Read and Workers AI Edit permissions>`
- `CLOUDFLARE_AI_MODEL=@cf/google/gemma-4-26b-a4b-it` (optional; this is the default)

The Student AI Coach uses `AI_STUDENT_COACH_PROVIDER=cloudflare` and the same Cloudflare account ID, token and model secret. Do not create duplicate credentials. The teacher and student provider-selection flags remain independent.

## Optional OpenAI fallback

OpenAI remains available only when explicitly selected with `AI_TEACHER_ASSISTANT_PROVIDER=openai` and a valid server-side `OPENAI_API_KEY`. It is not the default pilot route. Do not add API credits or enable paid use without E&P approval.

## Security and workflow

- Requests require an authenticated E&P user and an active teacher assignment in the selected school.
- The database atomically enforces the 20-generation rolling 24-hour quota; client-supplied limits are ignored.
- The usage table stores minimal metadata only, not prompts or generated drafts.
- Provider response bodies are never written to logs.
- Generated material remains a draft marked for teacher review. Saving and publishing remain separate teacher actions.
- Keep provider credentials server-side. Never add them to frontend variables, source control or browser requests.
- Do not send identifiable student information or sensitive records to the provider. In particular, marking-feedback requests must use anonymized student responses.
- The teacher and student features share Cloudflare's daily free allocation of 10,000 Neurons on the Workers Free plan. The allowance is account-wide, not reserved per feature. If exhausted, requests are blocked until reset; monitor usage and do not upgrade or enable paid overage without approval.
- School privacy review, notices and any required consents must be completed before real student information is processed.

## Deployment

This repository change does not modify production secrets, deploy the Edge Function or apply the quota migration. An authorized administrator must configure/confirm the Cloudflare secrets, review and apply the new migration, then deploy `generate-teaching-material`. Verify a successful lesson generation and the returned usage values before announcing availability.
