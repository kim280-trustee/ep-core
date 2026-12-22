# Student AI Coach provider configuration

The Student AI Coach supports centrally managed providers. Students use their existing E&P Learning accounts; they never create provider accounts or receive API credentials.

## Recommended initial provider: Groq

Groq is an optional provider adapter, not a guaranteed free service. Its published production-model rates are usage-based and may change. Do not enable it until E&P has reviewed the current pricing, set a spending limit where available, and explicitly approved the expected cost. A free developer account or rate-limited plan must not be assumed to mean all inference is free.

Set these Supabase Edge Function secrets:

- `AI_STUDENT_COACH_PROVIDER=groq`
- `GROQ_API_KEY=<secret generated in the E&P-owned GroqCloud account>`
- `GROQ_MODEL=openai/gpt-oss-20b` (or another currently available production model)

The function fails closed if `AI_STUDENT_COACH_PROVIDER` is not explicitly configured. The API key must be stored as a server-side Supabase secret and must never be added to frontend environment variables, source control, or client requests.

To use OpenAI instead, set `AI_STUDENT_COACH_PROVIDER=openai`, configure `OPENAI_API_KEY`, and optionally set `OPENAI_MODEL`.

## Privacy and student safeguards

- The function authenticates the E&P Learning user and verifies access to published learning content before making a provider request.
- It applies the existing server-side per-student usage quota.
- Provider credentials are read only inside the Edge Function.
- Provider error bodies are not written to application logs because they may echo submitted content.
- The function rejects common email, phone-number and student/national-ID patterns in student questions and redacts those patterns from lesson titles and lesson context. This cannot reliably detect names or every form of personal information.
- Do not send student names, student IDs, contact details, grades, parent details, or other identifiable/sensitive student information to an external provider.
- Groq's Trust Center says inputs/outputs may be retained for up to 30 days in certain reliability or abuse-monitoring circumstances. Enable Global Zero Data Retention in the provider console before any pilot involving student-generated content, and verify the setting.
- The school must complete its student/parent notice, applicable privacy review and any required agreements/consents before sending real student content to an external provider. Recheck current provider terms, data location, retention controls, available models and pricing before launch.

## Deployment

No secret is included in this repository. After an administrator has created and approved the provider account, add the secrets in Supabase Edge Function secrets and deploy the updated `learning-student-ai-coach` function. This repository change alone does not enable live AI.
