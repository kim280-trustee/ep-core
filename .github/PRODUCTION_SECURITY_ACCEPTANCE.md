# Production security acceptance checklist

This checklist separates automated repository validation, verified account controls, live read-only database findings, and release gates requiring operator approval. A green CI run is not a production-security sign-off.

## Repository and source control

- [x] Dependency graph enabled.
- [x] Dependabot alerts, malware alerts, and Dependabot security updates enabled.
- [x] Dependabot version-update configuration committed in `.github/dependabot.yml`.
- [ ] Confirm automatic dependency submission and private vulnerability reporting settings.
- [x] Active GitHub rulesets verified:
  - `Protect E&P Integration` targets `integration/paul-edna-reconciled-20261221`; requires pull requests and conversation resolution; blocks deletion and force pushes; no bypass actors.
  - `Protect E&P Production` targets the repository default branch `develop`; requires pull requests and conversation resolution; blocks deletion and force pushes; no bypass actors.
- [ ] Add at least one required approval to protected rulesets where the collaboration workflow supports it. Current rulesets require zero approvals.
- [x] CodeQL and Gitleaks workflows are configured and the reviewed PR head has passed both.

## Account protection

- [x] GitHub account MFA enabled; recovery codes saved by the account owner.
- [x] Supabase account MFA enabled; recovery codes saved by the account owner.
- [x] Cloudflare account TOTP enabled; recovery codes saved by the account owner.
- [ ] Review GitHub repository collaborators, Supabase project members, and Cloudflare Pages members; remove unused access and verify least privilege.
- [ ] Verify whether Supabase project-level MFA enforcement is enabled separately from account MFA.
- [ ] Keep recovery codes securely stored outside the repository and project.

## Supabase production project

- [x] Read-only review confirms 165 SECURITY DEFINER functions in public/private schemas have pinned search_path settings.
- [x] Read-only review confirms no inspected SECURITY DEFINER function is executable by anon.
- [x] Read-only review confirms 19 RLS-enabled public tables without policies have no direct anon/authenticated table privileges.
- [ ] Complete the per-RPC semantic authorization review and cross-tenant runtime role-matrix acceptance. The 107 authenticated-callable SECURITY DEFINER RPCs are intentional application endpoints; do not blanket-revoke EXECUTE or convert them to invoker security.
- [ ] Apply the five security migrations in PR #266 only after review, merge approval, a fresh backup, and an approved migration window.
- [ ] Re-run Supabase Security Advisor after the approved migrations and review all new findings.
- [ ] Enable leaked-password protection if the project plan supports it. It is currently unavailable on the Free plan; do not upgrade without cost approval.
- [ ] Verify project-level MFA enforcement, exposed API schemas, and project-member least privilege.
- [ ] Confirm no service-role key, database password, or provider secret is present in frontend variables or build artifacts.
- [ ] Preserve the first database backup's full SHA-256 fingerprint and create an encrypted off-device copy.
- [ ] Complete an isolated restore rehearsal. The first database archive is readable, but restoration has not yet been tested.
- [x] Current Storage inventory checked: zero buckets and zero objects. Recheck after the pending private-bucket migration is approved and applied.
- [ ] Reconcile deployed Edge Function source drift for `invite-parent` and `generate-teaching-material` before a release. All four deployed functions currently require JWT verification.

## Cloudflare production

- [x] Cloudflare account TOTP enabled.
- [ ] Review Pages project members, API tokens, deployment permissions, and environment-variable scope.
- [ ] Verify security headers from `public/_headers` on the production deployment after an approved release.
- [ ] Verify HTTPS redirect and production response headers.
- [ ] Confirm preview deployments do not contain production-only secrets.
- [ ] Review external origins and implement a tested Content Security Policy (CSP) before enabling one. CSP is intentionally not guessed or deployed until the required origins are inventoried.

## Release and recovery

- [ ] Capture a fresh pre-release database backup and verify its SHA-256 fingerprint.
- [ ] Approve a production migration window and deployment plan.
- [ ] Document and test rollback steps for frontend deployment and database migrations.
- [ ] Test login, logout, session expiry, role boundaries, and cross-tenant denial with non-owner test accounts.
- [ ] Test owner access using the explicitly bootstrapped Auth UUID; confirm non-admin accounts are denied.
- [ ] Review audit records for owner/admin changes.
- [ ] Remove the temporary no-index/robots restrictions only when public launch is approved.
- [ ] Record final security sign-off by the platform owner.

## Current validation snapshot — 2026-12-25

- PR #266 is open and unmerged. Reviewed head: `cb767f838a8467fb9568aecff55fdefc5cbe6b6b`.
- The prior reviewed head `bfdc2600b49af3f7d00d4dd103258fe489a757ef` passed CodeQL, secret scanning, Learning Security Migration Validation, Learning curriculum validation, and Student AI Coach provider validation.
- The documentation-only follow-up commit is undergoing its new CI run; do not report it as passed until all current-head checks finish.
- The production database migration history ends at `20261223030513`; the five security migrations in PR #266 are not applied.
- No production database, Edge Function, secret, Cloudflare configuration, deployment, or merge was changed during this review.

Do not describe E&P Learning as fully production-ready until the outstanding release gates above are completed and the platform owner approves the release.
