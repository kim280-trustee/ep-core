# Platform Curriculum Administrator Bootstrap

The central curriculum catalogue is platform-owned. School owners, school managers and teachers must not receive central publishing rights through their organization memberships.

## Provision the first administrator

1. Confirm the person has an active Supabase Auth account.
2. Confirm that account is linked to exactly one active `public.users.auth_user_id` Learning profile.
3. As a trusted database operator, run the following in the Supabase SQL editor after applying the platform curriculum migration. Replace both UUID placeholders with the administrator's Auth user UUID.

```sql
insert into public.learning_platform_curriculum_admins (auth_user_id, granted_by)
values ('<AUTH_USER_UUID>'::uuid, '<GRANTING_ADMIN_AUTH_USER_UUID>'::uuid);
```

For the first administrator, the granting operator may use the same UUID only if that operator is the person explicitly authorizing the bootstrap. Do not expose INSERT, UPDATE or DELETE on this table to authenticated application users.

## Security model

- The registry has RLS enabled and no client-facing table policies.
- Only trusted database operators can provision or revoke administrators.
- Application access is checked by `is_learning_platform_curriculum_admin()` and repeated inside every central import and publishing RPC.
- Central import writes global lesson/question drafts atomically per chunk.
- Evaluation keys remain inaccessible through direct table reads; the publish RPC verifies their presence.
- A school role or `learning.academic.manage` permission is not a platform administrator permission.
- Never add a school organization ID to central curriculum records.

## First-use verification

After provisioning, sign in as the administrator and confirm the Platform Curriculum Import action appears in the teacher content library. Confirm a non-admin account receives an access-denied message at the same route. Do not publish any curriculum pack until the imported draft totals, objective mappings, protected answer keys and teacher/student acceptance checks have been reviewed.
