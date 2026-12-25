# E&P Learning production security review — 2026-12-25

## Scope and safety

This review used read-only inspection of the live Supabase project and GitHub PR #266. No production database, Edge Function, secrets, Cloudflare settings, deployment, or merge was changed.

Repository: `kim280-trustee/ep-core`  
Security branch: `security/production-hardening-baseline-20261224`  
Pull request: https://github.com/kim280-trustee/ep-core/pull/266  
Reviewed head: `bfdc2600b49af3f7d00d4dd103258fe489a757ef`

## Automated validation

All five workflows for the reviewed PR head completed successfully:
- CodeQL Security Analysis.
- Secret scanning.
- Learning Security Migration Validation.
- Learning curriculum validation.
- Student AI Coach provider validation.

The PR remains open and unmerged.

## Live database security findings

Read-only database inspection returned:

- 165 SECURITY DEFINER functions across the `public` and `private` schemas.
- All 165 have an explicit `search_path` setting.
- No SECURITY DEFINER function in those schemas is executable by `anon`.
- Supabase's current linter reports 107 public SECURITY DEFINER functions executable by `authenticated`.
- All 107 authenticated-callable public functions contain a direct `auth.uid()` reference or a caller-bound authorization helper reference. The core identity and permission helpers were inspected: `learning_current_user_id()`, `learning_can_manage_academic_records(uuid)`, `is_organization_member(uuid)`, `has_permission(text)`, and `get_current_user_permissions()` derive authorization from `auth.uid()` and tenant-scoped membership/permission records.
- Nine public SECURITY DEFINER functions with no caller-identity marker are not executable by `anon`, `authenticated`, or `service_role`; they are internal trigger/notification helpers.
- 19 public tables have RLS enabled and no policies. None has direct SELECT, INSERT, UPDATE, or DELETE privileges for `anon` or `authenticated`.

### Interpretation of the 107 SECURITY DEFINER warnings

These are intentional authenticated RPC entry points, not a reason to revoke execution globally. The application uses SECURITY DEFINER RPCs to perform validated operations behind caller-bound identity and permission checks. A blanket revoke or conversion to SECURITY INVOKER would break application workflows and may change RLS behavior.

The repository's `learning_security_contract.sql` includes a production-wide contract requiring every authenticated-callable public SECURITY DEFINER function to contain a caller-identity or approved authorization-helper reference, in addition to checking anonymous execution and pinned search paths. Feature-specific authorization checks and the isolated role matrix remain necessary; a marker-based contract is not a substitute for a full semantic review of every RPC.

The 19 RLS/no-policy tables are intentionally inaccessible through direct API table grants. Do not add broad policies merely to silence the informational linter finding.

## Authentication and plan limitations

- GitHub, Supabase account, and Cloudflare account MFA/TOTP were enabled and recovery codes stored by the account owner.
- Supabase Auth leaked-password protection remains disabled because the current Supabase Free plan does not provide that control. Reassess if the project plan changes; do not upgrade or enable paid services without cost approval.
- The project remains on the Free plan, so managed daily database backups are unavailable.

## Storage and Edge Functions

Live Storage inventory:
- 0 buckets.
- 0 objects.
- No current Storage object export is required. Recheck after the pending Storage migration is approved and applied.

Four Edge Functions are active and all have `verify_jwt=true`:
- `invite-parent` v12.
- `invite-student` v11.
- `generate-teaching-material` v12.
- `learning-student-ai-coach` v14.

Deployed source comparison:
- `invite-student`: deployed source matches the reviewed branch.
- `learning-student-ai-coach`: deployed source matches the reviewed branch.
- `invite-parent`: deployed source differs. The branch version adds a fixed HTTPS-validated application URL and revokes a pending invitation if email delivery fails; the deployed version uses the request Origin for its redirect and does not perform that cleanup.
- `generate-teaching-material`: deployed source differs in the AI enable/disable feature-flag behavior. This is a release/configuration drift item and must be reconciled with the responsible feature owner before deploying the branch version.

Do not deploy or overwrite Edge Functions as part of this security review. Reconcile the two differences in a reviewed release.

## Production migration status

The live migration history currently ends at `20261223030513` (`increase_student_ai_coach_quota_to_8`). The five security migrations in PR #266 are not yet applied to production. This is expected because the PR is still open and no production migration was approved.

## Remaining release gates

1. Reconcile the two Edge Function source differences with their owners and approve the intended release versions.
2. Preserve the first database backup's complete SHA-256 fingerprint and copy the backup to encrypted off-device storage.
3. Perform an isolated restore rehearsal. Docker is required for a local Supabase stack; it is not required for the already completed direct `pg_dump` backup.
4. After the approved security migrations are applied in a controlled release, re-run Supabase security checks and verify the private Storage bucket contract.
5. Run authenticated cross-tenant role-matrix tests and representative portal acceptance tests against the release candidate.
6. Verify production security headers after an approved Cloudflare Pages deployment.
7. Reassess leaked-password protection if the plan changes.

## Release decision

PR #266's reviewed CI is green and the live read-only checks found no anonymous execution of SECURITY DEFINER functions, no unprotected public tables in the inspected API surface, and no direct API access to the 19 policy-less RLS tables.

This is not a production sign-off yet. The isolated restore rehearsal, encrypted off-device copy, Edge Function drift reconciliation, approved migration rollout, and post-release verification remain outstanding. Do not merge or deploy until the owner approves the release and these gates are satisfied.
