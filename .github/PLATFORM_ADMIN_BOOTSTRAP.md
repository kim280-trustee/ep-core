# Platform owner bootstrap (one-time, trusted operator action)

The platform administrator list is stored in the private schema and is not exposed to browser clients. No account is automatically made an owner by email, profile metadata, tenant role, or client-side code.

## Assign the first owner

1. Sign in to the production Supabase Dashboard using the project-owner account.
2. Open **SQL Editor**. First identify the exact Auth account that Paul uses to sign in:

```sql
select id, email, created_at
from auth.users
where lower(email) = lower('<PAUL_EXACT_LOGIN_EMAIL>');
```

3. Confirm the returned email is Paul's verified login address and copy the exact UUID. If the query returns zero or more than one row, stop and resolve the identity first.
4. Insert the owner using that UUID:

```sql
insert into private.platform_admins (auth_user_id, access_level, is_active)
values ('<VERIFIED_AUTH_USER_UUID>'::uuid, 'owner', true)
on conflict (auth_user_id) do update
set access_level = 'owner',
    is_active = true,
    updated_at = now();
```

5. Sign out and back in, then open `/platform-admin`. Confirm the console loads as **OWNER ACCESS**.
6. Assign Edna only the access level and permissions she has explicitly been approved to hold. Do not give development collaborators owner access by default.

## Platform administrator access levels

- `owner`: Paul’s full platform-owner access, including institution onboarding/status, plans, subscriptions, invoices, revenue and audit history.
- `operations`: institution operations and subscription/plan visibility; no collected-revenue totals, invoices or administrator audit history.
- `support`: institution directory and basic platform counts only; no billing or financial records.

All write operations remain owner-only in this first release. These roles are not school-level roles and do not grant tenant access.

This is a trusted SQL Editor operation. Never expose a service-role key, create a browser-side owner-registration flow, or allow users to insert/update `private.platform_admins`. Keep the SQL Editor/bootstrap operation under the project owner's control.

## Operational notes

- The dashboard is separate from School Admin.
- Institution and subscription changes require an audit reason and are recorded in `private.platform_admin_audit_log`.
- Billing tables are private. Browser reads/writes go through caller-checked RPCs.
- Payment provider webhooks must be verified server-side and deduplicated using `(provider, provider_event_id)` before they can change invoice or subscription state.
- No payment provider is configured by this migration. Do not mark invoices paid based on browser callbacks or screenshots.
