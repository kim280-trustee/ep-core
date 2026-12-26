# Student AI Coach provider configuration

The Student AI Coach supports centrally managed providers. Students use their existing E&P Learning accounts; they never create provider accounts or receive API credentials.

## Recommended pilot provider: Cloudflare Workers AI

Cloudflare Workers AI offers a Free plan allocation of 10,000 Neurons per day. The recommended model for this pilot is Google's Gemma 4 26B A4B (`@cf/google/gemma-4-26b-a4b-it`), which Cloudflare lists as available on the Workers Free plan and with zero-data-retention handling. On the Free plan, requests beyond the daily allocation are blocked until the allocation resets or the account upgrades; they are not automatically billed as overage. Keep the account on the Free plan unless E&P explicitly approves a paid upgrade. Check the current model's neuron usage before launch. Cloudflare's current model pricing table lists this model at 9,091 Neurons per million input tokens and 27,273 Neurons per million output tokens (approximately $0.10/M input and $0.30/M output on paid usage). The daily free allowance is shared across Workers AI use on the account, not reserved solely for this feature.

Configure these Supabase Edge Function secrets:

- `AI_STUDENT_COACH_PROVIDER=cloudflare`
- `CLOUDFLARE_ACCOUNT_ID=<E&P Cloudflare account ID>`
- `CLOUDFLARE_API_TOKEN=<server-side token with Workers AI Read and Workers AI Edit permissions>`
- `CLOUDFLARE_AI_MODEL=@cf/google/gemma-4-26b-a4b-it` (optional; this is the default)

Cloudflare documents OpenAI-compatible chat-completion endpoints for Workers AI. Gemma 4 26B A4B supports this endpoint and is marked zero-data-retention in Cloudflare's model catalogue. Cloudflare says it does not use Workers AI customer content to train models. Do not enable request-body logging or caching for student prompts.

The function fails closed if `AI_STUDENT_COACH_PROVIDER` is not explicitly configured. The account ID and API token must remain server-side and must never be added to frontend environment variables, source control, or client requests.

## Optional paid alternatives

Groq is available as an optional adapter, but its published production-model rates are usage-based. Do not enable it without explicit E&P cost approval. Set `AI_STUDENT_COACH_PROVIDER=groq`, `GROQ_API_KEY`, and optionally `GROQ_MODEL`.

OpenAI is also retained as an alternative. Set `AI_STUDENT_COACH_PROVIDER=openai`, configure `OPENAI_API_KEY`, and optionally set `OPENAI_MODEL`.

## Privacy and student safeguards

- The function authenticates the E&P Learning user and verifies access to published learning content before making a provider request.
- It applies the existing server-side 8 responses per student in a rolling 24-hour window.
- Provider credentials are read only inside the Edge Function.
- Provider error bodies are not written to application logs because they may echo submitted content.
- The function rejects common email, phone-number and student/national-ID patterns in student questions and redacts those patterns from lesson titles and lesson context. This cannot reliably detect names or every form of personal information.
- Do not send student names, student IDs, contact details, grades, parent details, or other identifiable/sensitive student information to an external provider.
- For Cloudflare Workers AI, verify the current Zero Data Retention commitments and disable any application logging/caching that could retain prompt bodies. For Groq, enable Global Zero Data Retention before any pilot; its Trust Center describes limited retention exceptions.
- The school must complete its student/parent notice, applicable privacy review and any required agreements/consents before sending real student content to an external provider. Recheck current provider terms, data location, retention controls, available models and pricing before launch.

## Deployment

No secret is included in this repository. After an administrator has created and approved the provider account, add the secrets in Supabase Edge Function secrets and deploy the updated `learning-student-ai-coach` function. This repository change alone does not enable live AI.


## Pilot quota

The school pilot allows **8 Student AI Coach responses per student in a rolling 24-hour window**. The allowance is reserved atomically by the server and cannot be raised by client requests. Teacher AI uses a separate 20-generation rolling 24-hour allowance per teacher. Both features consume the same Cloudflare Workers AI daily account allocation, so E&P must monitor total Neurons usage across the account.
