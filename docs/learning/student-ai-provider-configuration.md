# Student AI Coach provider configuration

The Student AI Coach supports centrally managed providers. Students use their existing E&P Learning accounts; they never create provider accounts or receive API credentials.

## Recommended initial provider: Groq

Use a GroqCloud account owned by E&P Technologies. The free developer tier is subject to model-specific rate limits and may change. Check the provider console before enabling a pilot.

Set these Supabase Edge Function secrets:

- `AI_STUDENT_COACH_PROVIDER=groq`
- `GROQ_API_KEY=<secret generated in the E&P-owned GroqCloud account>`
- `GROQ_MODEL=openai/gpt-oss-20b` (or another currently available production model)

The function defaults to Groq and `openai/gpt-oss-20b` if the provider/model variables are omitted. The API key must be stored as a server-side Supabase secret and must never be added to frontend environment variables, source control, or client requests.

To use OpenAI instead, set `AI_STUDENT_COACH_PROVIDER=openai`, configure `OPENAI_API_KEY`, and optionally set `OPENAI_MODEL`.

## Privacy and student safeguards

- The function authenticates the E&P Learning user and verifies access to published learning content before making a provider request.
- It applies the existing server-side per-student usage quota.
- Provider credentials are read only inside the Edge Function.
- Provider error bodies are not written to application logs because they may echo submitted content.
- Do not submit student names, student IDs, contact details, grades, parent details, or other identifiable/sensitive student information to the free provider tier.
- The school must complete its student/parent notice and applicable privacy review before sending real student content to an external provider. Provider terms, retention controls, available models, and free-tier limits must be rechecked before launch.

## Deployment

No secret is included in this repository. After an administrator has created and approved the provider account, add the secrets in Supabase Edge Function secrets and deploy the updated `learning-student-ai-coach` function. This repository change alone does not enable live AI.
