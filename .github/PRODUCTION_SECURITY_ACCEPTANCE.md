# Production security acceptance checklist

This checklist separates repository automation from controls that require account-owner action. A green CI run is not a production-security sign-off.

## Repository and source control

- [ ] Enable the repository dependency graph.
- [ ] Enable Dependabot security alerts and security update pull requests.
- [ ] Configure branch protection for the production integration branch:
  - Require pull requests and at least one review where available.
  - Require the build/lint, security migration, CodeQL and secret-scanning checks.
  - Block force pushes and deletion.
  - Restrict direct pushes and bypass permissions to the minimum required.
- [ ] Verify the effective rules in GitHub repository settings. The API integration used during this work did not provide branch-protection read access; no ruleset was returned by the rulesets endpoint.

## Account protection

- [ ] Enable MFA/passkeys for GitHub, Supabase and Cloudflare owner accounts.
- [ ] Review organization/repository collaborators and remove unused access.
- [ ] Confirm Edna and other collaborators have only the permissions required for their assigned work.
- [ ] Store recovery codes securely outside the repository and project.

## Supabase production project

- [ ] Apply approved migrations only after the migration PR is reviewed and merged.
- [ ] Enable leaked-password protection in Supabase Auth if the current project plan supports it.
- [ ] Require MFA for project dashboard access.
- [ ] Confirm production API exposed schemas do not include the private schema.
- [ ] Confirm no service-role key, database password or provider secret is present in frontend variables or build artifacts.
- [ ] Configure automated backups and confirm retention meets the business recovery target.
- [ ] Perform a documented restore rehearsal into a non-production project.
- [ ] Confirm database/network access and project-owner access are limited to trusted operators.

## Cloudflare production

- [ ] Require MFA for Cloudflare owner accounts.
- [ ] Review Pages project members, API tokens and deployment permissions.
- [ ] Confirm the security headers from `public/_headers` are active on the production deployment after an approved release.
- [ ] Verify the production response headers and HTTPS redirect.
- [ ] Confirm preview deployments do not contain production-only secrets.

## Release and recovery

- [ ] Approve a production migration window and capture a pre-release backup.
- [ ] Document rollback steps for frontend deployment and database migrations.
- [ ] Test login, logout, session expiry, role boundaries and cross-tenant denial with non-owner test accounts.
- [ ] Test owner access using the explicitly bootstrapped Auth UUID; confirm non-admin accounts are denied.
- [ ] Review audit records for owner/admin changes.
- [ ] Remove the temporary no-index/robots restrictions only when the public launch is approved.
- [ ] Record final sign-off by the platform owner.

## Current limitations

- Automated checks validate repository artifacts and isolated database migration behavior; they do not enable MFA, Auth leaked-password protection, branch protection, backups or restore procedures.
- The security headers and robots policy in this branch are preview-only until an approved production deployment.
- Do not describe the platform as fully production-ready until every applicable checklist item above is verified.
