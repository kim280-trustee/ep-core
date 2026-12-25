# E&P Learning backup and recovery plan

## Current platform constraints

The Supabase organization currently uses the Free plan. Supabase-managed daily downloadable database backups are not available on this plan. E&P Learning therefore maintains an independent backup.

Official references:
- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore
- https://supabase.com/docs/reference/cli/supabase-db-dump

## Backup scope

A PostgreSQL database dump is not a complete Supabase project backup. Maintain separate recovery copies or deployment records for:

- PostgreSQL schema, data, functions, policies, triggers, and database metadata.
- Storage bucket configuration and object files. Database dumps contain Storage metadata, not the underlying files.
- Edge Function source and deployment configuration.
- Auth provider settings, redirect URLs, SMTP configuration, MFA configuration, and project-level settings.
- Cloudflare Pages configuration, environment variable names, domains, and the last known-good deployment.
- Supabase migrations and application source in GitHub.

Never commit database dumps, database connection strings, passwords, access tokens, service-role keys, or auth secrets to Git.

## Windows database backup using the installed PostgreSQL tools

Docker and the Supabase CLI are not required for a direct PostgreSQL custom-format dump. Docker is useful later for a local Supabase restore rehearsal.

Verified operator environment:
- Windows PowerShell.
- PostgreSQL client tools 18.6.
- Supabase database reached through the Session Pooler.
- Database: `postgres`.
- Project reference: `zcutsqbzvydyosfgrbdi`.

Create a dated backup folder outside the repository:

```powershell
$backupRoot = Join-Path $env:USERPROFILE "EPLearningBackups"
$backupDate = Get-Date -Format "yyyy-MM-dd"
$backupDir = Join-Path $backupRoot $backupDate
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
```

Create a compressed custom-format database dump. The password is requested interactively and must never be placed in the command or committed to a file:

```powershell
& "C:\Program Files\PostgreSQL\18\bin\pg_dump.exe" `
  -h "aws-0-ap-southeast-1.pooler.supabase.com" `
  -p 5432 `
  -U "postgres.zcutsqbzvydyosfgrbdi" `
  -d postgres `
  -W `
  -F c `
  -f "$backupDir\ep-learning-full.dump"
```

Verify the archive is readable and record its size:

```powershell
& "C:\Program Files\PostgreSQL\18\bin\pg_restore.exe" --list "$backupDir\ep-learning-full.dump" | Select-Object -First 10
Get-Item "$backupDir\ep-learning-full.dump" | Select-Object Name, @{Name="SizeMB";Expression={[math]::Round($_.Length/1MB,2)}}, LastWriteTime
Get-FileHash "$backupDir\ep-learning-full.dump" -Algorithm SHA256
```

The custom-format dump does not include cluster-global role definitions. Supabase-managed roles and project configuration must be handled according to the current Supabase restore guide. Do not assume a single `pg_dump` archive is a complete project recovery image.

## First backup record — 2026-12-25

- Database archive: `ep-learning-full.dump`.
- Size: 4.95 MB.
- Format: PostgreSQL custom archive, gzip compression.
- Archive directory entries: 2,586.
- Source database version reported by the archive: PostgreSQL 17.6.
- Client utility: `pg_dump` 18.6.
- Archive listing: verified readable with `pg_restore --list`.
- SHA-256: calculated by the operator; the complete value must be retained in the local backup inventory (not in Git or chat).
- Off-device encrypted copy: not yet confirmed.
- Isolated restore rehearsal: not yet completed.

## Current Storage and Edge Function inventory — 2026-12-25

Live read-only inspection found:
- Storage buckets: 0.
- Storage objects: 0.
- Therefore there are no existing Storage objects to export at this time. Recheck after the security migrations are approved and applied; the repository's Storage contract expects the private `learning-project-submissions` bucket to exist after its migration.
- Four active Edge Functions were found: `invite-parent` v12, `invite-student` v11, `generate-teaching-material` v12, and `learning-student-ai-coach` v14. All currently require JWT verification.
- Edge Function source is tracked in the repository. Live source matches the branch for `invite-student` and `learning-student-ai-coach`; it differs for `invite-parent` and `generate-teaching-material`. Reconcile these differences before a release. Do not overwrite or deploy live functions as part of a backup operation.

## Secure storage and verification

- Store backups in an encrypted location outside the repository (for example, an encrypted external drive or encrypted cloud storage with MFA).
- Keep at least one copy separate from the laptop.
- Do not send backup files through chat or email.
- Treat dumps as highly sensitive: they may contain student and parent personal data, password hashes, MFA factor secrets, and active refresh tokens.
- Record the backup date, project reference, utility version, file sizes, and full SHA-256 hashes in a separate inventory that contains no secrets.
- Verify each archive is non-empty and readable. Periodically test restoration into a separate, isolated environment before relying on the backup.

## Restore and disaster recovery

Never test a restore against the live E&P Learning project.

For a restore rehearsal:
1. Use a separate, isolated local Supabase stack (Docker) or a separate non-production Supabase project. A separate hosted project may incur cost; confirm cost before creating one.
2. Restore the database archive using the current Supabase/PostgreSQL restore procedure, accounting for Supabase-managed roles and extensions.
3. Restore or recreate Storage buckets and restore object files separately if any exist.
4. Reconfigure settings not included in the database dump, including Auth, Edge Functions, Storage, Realtime, extensions, and integrations.
5. Run application security checks and verify tenant isolation and representative student, teacher, parent, and school-admin workflows.
6. Record missing objects, settings, and manual recovery steps.

Do not claim full disaster-recovery readiness until an isolated restore rehearsal is complete and every required non-database component has a documented recovery path.

## Backup cadence and ownership

- Before every production database migration: create and verify a fresh backup.
- During the pilot: create a manual backup at least weekly, and after significant data imports or configuration changes.
- Keep dated copies with restricted access and a documented retention policy.
- Revisit managed daily backups and Point-in-Time Recovery if the platform moves to a paid plan. Do not enable paid add-ons without explicit cost review and approval.

## Current status

- [x] PostgreSQL 18.6 backup and restore utilities verified on Windows.
- [x] First database archive created and verified readable.
- [ ] Full SHA-256 fingerprint saved in the local backup inventory.
- [ ] Encrypted off-device database backup copy verified.
- [x] Storage inventory checked: zero buckets and zero objects currently exist.
- [x] Four deployed Edge Functions inventoried; source drift identified for two.
- [ ] Isolated restore rehearsal completed.
- [ ] Recovery checklist and restore results recorded.
