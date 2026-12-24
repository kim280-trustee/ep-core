# E&P Learning backup and recovery plan

## Current platform constraints

The Supabase organization currently uses the Free plan. Supabase's managed daily downloadable database backups are available on Pro, Team, and Enterprise plans, not Free. The project therefore needs an independently maintained backup.

Official references:
- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore
- https://supabase.com/docs/reference/cli/supabase-db-dump

## Backup scope

A database dump alone is not a complete Supabase project backup. Maintain separate recovery copies or deployment records for:

- PostgreSQL roles, schema, policies, functions, triggers, and application data.
- Storage bucket objects and bucket configuration. Database dumps contain Storage metadata, not the actual uploaded files.
- Edge Function source and configuration.
- Auth provider settings, redirect URLs, SMTP configuration, MFA configuration, and project-level settings.
- Cloudflare Pages configuration, environment variable names, domains, and the last known-good deployment.
- Supabase migrations and application source in GitHub.

Never commit database dumps, database connection strings, passwords, access tokens, service-role keys, or auth secrets to Git.

## Manual database backup on Windows

Prerequisites:
- Supabase CLI v3.
- Docker Desktop running (the CLI uses a container for pg_dump).
- Access to the E&P Learning Supabase project and its database password.

1. Open PowerShell in the E&P Learning repository.
2. Authenticate with the Supabase CLI: `supabase login`.
3. Link the local repository to project `zcutsqbzvydyosfgrbdi` using `supabase link --project-ref zcutsqbzvydyosfgrbdi`. Enter the database password only into the CLI prompt. Do not paste it into chat or save it in the repository.
4. Create a dated backup folder outside the Git repository:

```powershell
$backupRoot = Join-Path $env:USERPROFILE "EPLearningBackups"
$backupDate = Get-Date -Format "yyyy-MM-dd"
$backupDir = Join-Path $backupRoot $backupDate
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
```

5. From the repository root, create separate dumps using the Supabase CLI documented backup flow:

```powershell
supabase db dump --remote=zcutsqbzvydyosfgrbdi -f "$backupDir\roles.sql" --role-only
supabase db dump --remote=zcutsqbzvydyosfgrbdi -f "$backupDir\schema.sql"
supabase db dump --remote=zcutsqbzvydyosfgrbdi -f "$backupDir\data.sql" --use-copy --data-only -x "storage.buckets_vectors" -x "storage.vector_indexes"
```

Confirm the CLI output identifies the intended project before treating the files as a valid backup. If the CLI version rejects the `--remote` project reference after linking, use the current CLI help output and official reference; do not substitute an unreviewed command.

## Secure storage and verification

- Store the backup in an encrypted location outside the repository (for example, an encrypted external drive or encrypted cloud storage with MFA).
- Keep at least one copy separate from the laptop.
- Do not send backup files through chat or email.
- Treat dumps as highly sensitive: they may contain student and parent personal data, password hashes, MFA factor secrets, and active refresh tokens.
- Record the backup date, project reference, CLI version, file sizes, and SHA-256 hashes in a separate inventory that contains no secrets.
- Verify that each dump file is non-empty and that the CLI completed successfully. Periodically test restore into a separate, isolated Supabase project before relying on the backup.

## Restore and disaster recovery

Never test a restore against the live E&P Learning project.

For a restore test:
1. Create a separate recovery project (confirm any Supabase cost before creating it).
2. Restore roles, schema, and data in the order specified by Supabase's current restore guide.
3. Reconfigure settings not included in database dumps, including Auth, Edge Functions, Storage objects, Realtime, extensions, and integrations.
4. Run the application security checks and verify tenant isolation and representative student, teacher, parent, and school-admin workflows.
5. Record any missing objects, settings, or manual recovery steps.

A database dump does not back up uploaded Storage objects. Those objects require a separate export and restore procedure. Do not claim full disaster-recovery readiness until database and Storage recovery have both been tested.

## Backup cadence and ownership

- Before every production database migration: create and verify a fresh backup.
- During the pilot: create a manual backup at least weekly, and after significant data imports or configuration changes.
- Keep dated copies with restricted access and a documented retention policy.
- Revisit managed daily backups and Point-in-Time Recovery if the platform moves to a paid plan. Do not enable paid add-ons without explicit cost review and approval.

## Current status

- [ ] Supabase CLI and Docker Desktop availability confirmed on the operator's Windows machine.
- [ ] First off-site database backup created and verified.
- [ ] Storage objects separately backed up.
- [ ] Isolated restore test completed successfully.
- [ ] Recovery checklist and restore results recorded.
