-- E&P platform owner console and billing foundation.
-- Private tables are never exposed through PostgREST. All browser access is
-- through caller-verified RPCs; provider webhook processing remains server-only.

begin;

alter table public.organizations
  add column if not exists institution_type text not null default 'school'
  check (institution_type in ('school', 'hospital', 'bank', 'hotel', 'business', 'other'));

create table if not exists private.platform_admins (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  access_level text not null check (access_level in ('owner', 'operations', 'support')),
  is_active boolean not null default true,
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists private.platform_admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_auth_user_id uuid not null references auth.users(id),
  action text not null,
  target_type text not null,
  target_id uuid,
  reason text,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create table if not exists private.billing_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  billing_interval text not null check (billing_interval in ('monthly', 'yearly')),
  amount numeric(12,2) not null check (amount >= 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  features jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists private.tenant_subscriptions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete restrict,
  plan_id uuid not null references private.billing_plans(id) on delete restrict,
  status text not null default 'trialing'
    check (status in ('trialing', 'active', 'past_due', 'canceled')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  trial_ends_at timestamptz,
  cancel_at_period_end boolean not null default false,
  provider text,
  provider_customer_id text,
  provider_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_subscription_id)
);

create index if not exists tenant_subscriptions_tenant_status_idx
  on private.tenant_subscriptions (tenant_id, status);
create index if not exists tenant_subscriptions_period_end_idx
  on private.tenant_subscriptions (current_period_end);

create table if not exists private.billing_invoices (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete restrict,
  subscription_id uuid references private.tenant_subscriptions(id) on delete restrict,
  invoice_number text not null unique,
  status text not null default 'draft'
    check (status in ('draft', 'open', 'paid', 'void', 'overdue')),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  subtotal numeric(12,2) not null default 0 check (subtotal >= 0),
  tax_amount numeric(12,2) not null default 0 check (tax_amount >= 0),
  total_amount numeric(12,2) not null default 0 check (total_amount >= 0),
  due_at timestamptz,
  paid_at timestamptz,
  provider_reference text,
  line_items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists billing_invoices_tenant_status_idx
  on private.billing_invoices (tenant_id, status);
create index if not exists billing_invoices_due_at_idx
  on private.billing_invoices (due_at) where status in ('open', 'overdue');

create table if not exists private.billing_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  provider_event_id text not null,
  event_type text not null,
  payload jsonb not null,
  processing_status text not null default 'received'
    check (processing_status in ('received', 'processing', 'processed', 'failed')),
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  last_error text,
  unique (provider, provider_event_id)
);

alter table private.platform_admins enable row level security;
alter table private.platform_admin_audit_log enable row level security;
alter table private.billing_plans enable row level security;
alter table private.tenant_subscriptions enable row level security;
alter table private.billing_invoices enable row level security;
alter table private.billing_webhook_events enable row level security;

revoke all on private.platform_admins, private.platform_admin_audit_log,
  private.billing_plans, private.tenant_subscriptions,
  private.billing_invoices, private.billing_webhook_events
  from public, anon, authenticated;
grant all on private.platform_admins, private.platform_admin_audit_log,
  private.billing_plans, private.tenant_subscriptions,
  private.billing_invoices, private.billing_webhook_events
  to service_role;

create or replace function public.platform_admin_get_console()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_auth_user_id uuid := (select auth.uid());
  v_access_level text;
  v_result jsonb;
begin
  if v_auth_user_id is null then
    raise exception 'Authentication is required' using errcode = '42501';
  end if;

  select admin.access_level into v_access_level
  from private.platform_admins admin
  where admin.auth_user_id = v_auth_user_id
    and admin.is_active;

  if v_access_level is null then
    raise exception 'Platform administrator access is required' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'access_level', v_access_level,
    'metrics', jsonb_build_object(
      'tenants', (select count(*) from public.tenants),
      'organizations', (select count(*) from public.organizations),
      'active_organizations', (select count(*) from public.organizations where status = 'active'),
      'users', (select count(*) from public.users),
      'active_memberships', (select count(*) from public.organization_memberships where status = 'active'),
      'active_subscriptions', (select count(*) from private.tenant_subscriptions where status = 'active') + (select count(*) from private.individual_subscriptions where status = 'active'),
      'trial_subscriptions', (select count(*) from private.tenant_subscriptions where status = 'trialing') + (select count(*) from private.individual_subscriptions where status = 'trialing'),
      'individual_subscriptions', (select count(*) from private.individual_subscriptions),
      'open_invoices', (select count(*) from private.billing_invoices where status in ('open', 'overdue')),
      'overdue_invoices', (select count(*) from private.billing_invoices where status = 'overdue')
    ),
    'revenue_by_currency', coalesce((
      select jsonb_agg(jsonb_build_object('currency', totals.currency, 'amount', totals.amount))
      from (
        select invoice.currency, sum(invoice.total_amount) as amount
        from private.billing_invoices invoice
        where invoice.status = 'paid'
        group by invoice.currency
        order by invoice.currency
      ) totals
    ), '[]'::jsonb),
    'organizations', coalesce((
      select jsonb_agg(to_jsonb(org_row) order by org_row.created_at desc)
      from (
        select org.id, org.tenant_id, tenant.name as tenant_name,
               org.name, org.institution_type, org.code, org.country, org.currency, org.timezone,
               org.status, org.created_at,
               (select count(*) from public.users u where u.tenant_id = org.tenant_id) as user_count
        from public.organizations org
        join public.tenants tenant on tenant.id = org.tenant_id
        order by org.created_at desc
        limit 100
      ) org_row
    ), '[]'::jsonb),
    'plans', coalesce((
      select jsonb_agg(to_jsonb(plan_row) order by plan_row.created_at desc)
      from (
        select id, code, name, description, billing_interval, amount,
               currency, features, is_active, created_at
        from private.billing_plans
        order by created_at desc
      ) plan_row
    ), '[]'::jsonb),
    'subscriptions', coalesce((
      select jsonb_agg(to_jsonb(subscription_row) order by subscription_row.created_at desc)
      from (
        select subscription.id, subscription.tenant_id, tenant.name as tenant_name,
               'institution'::text as account_type,
               plan.name as plan_name, plan.code as plan_code, plan.amount,
               plan.currency, subscription.status, subscription.current_period_start,
               subscription.current_period_end, subscription.trial_ends_at,
               subscription.cancel_at_period_end, subscription.created_at
        from private.tenant_subscriptions subscription
        join public.tenants tenant on tenant.id = subscription.tenant_id
        join private.billing_plans plan on plan.id = subscription.plan_id
        union all
        select subscription.id, null::uuid as tenant_id, 'Individual learner'::text as tenant_name,
               'individual'::text as account_type,
               plan.name as plan_name, plan.code as plan_code, plan.amount,
               plan.currency, subscription.status, subscription.current_period_start,
               subscription.current_period_end, subscription.trial_ends_at,
               subscription.cancel_at_period_end, subscription.created_at
        from private.individual_subscriptions subscription
        join private.billing_plans plan on plan.id = subscription.plan_id
      ) subscription_row
      order by subscription_row.created_at desc
      limit 100
    ), '[]'::jsonb),
    'invoices', coalesce((
      select jsonb_agg(to_jsonb(invoice_row) order by invoice_row.created_at desc)
      from (
        select invoice.id, invoice.tenant_id,
               coalesce(tenant.name, 'Individual learner') as tenant_name,
               case when invoice.tenant_id is null then 'individual' else 'institution' end as account_type,
               invoice.invoice_number, invoice.status, invoice.currency,
               invoice.subtotal, invoice.tax_amount, invoice.total_amount,
               invoice.due_at, invoice.paid_at, invoice.created_at
        from private.billing_invoices invoice
        left join public.tenants tenant on tenant.id = invoice.tenant_id
        order by invoice.created_at desc
        limit 100
      ) invoice_row
    ), '[]'::jsonb),
    'audit_log', coalesce((
      select jsonb_agg(to_jsonb(audit_row) order by audit_row.created_at desc)
      from (
        select id, actor_auth_user_id, action, target_type, target_id,
               reason, before_data, after_data, created_at
        from private.platform_admin_audit_log
        order by created_at desc
        limit 50
      ) audit_row
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$function$;

create or replace function public.platform_admin_update_organization_status(
  p_organization_id uuid,
  p_status text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_auth_user_id uuid := (select auth.uid());
  v_access_level text;
  v_before jsonb;
begin
  select admin.access_level into v_access_level
  from private.platform_admins admin
  where admin.auth_user_id = v_auth_user_id and admin.is_active;

  if v_access_level is distinct from 'owner' then
    raise exception 'Only the platform owner can change institution status' using errcode = '42501';
  end if;
  if p_status not in ('active', 'suspended', 'pending') then
    raise exception 'Unsupported institution status';
  end if;
  if nullif(btrim(p_reason), '') is null then
    raise exception 'A reason is required for institution status changes';
  end if;

  select to_jsonb(org) into v_before
  from public.organizations org
  where org.id = p_organization_id
  for update;

  if v_before is null then
    raise exception 'Institution was not found';
  end if;

  update public.organizations
  set status = p_status, updated_at = now()
  where id = p_organization_id;

  insert into private.platform_admin_audit_log (
    actor_auth_user_id, action, target_type, target_id, reason, before_data, after_data
  ) values (
    v_auth_user_id, 'organization.status.changed', 'organization',
    p_organization_id, btrim(p_reason), v_before,
    jsonb_build_object('status', p_status)
  );
end;
$function$;

create or replace function public.platform_admin_save_billing_plan(
  p_code text,
  p_name text,
  p_billing_interval text,
  p_amount numeric,
  p_currency text,
  p_description text default null,
  p_features jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_auth_user_id uuid := (select auth.uid());
  v_access_level text;
  v_plan_id uuid;
begin
  select admin.access_level into v_access_level
  from private.platform_admins admin
  where admin.auth_user_id = v_auth_user_id and admin.is_active;

  if v_access_level is distinct from 'owner' then
    raise exception 'Only the platform owner can manage billing plans' using errcode = '42501';
  end if;
  if nullif(btrim(p_code), '') is null or nullif(btrim(p_name), '') is null then
    raise exception 'Plan code and name are required';
  end if;
  if p_billing_interval not in ('monthly', 'yearly') or p_amount < 0 then
    raise exception 'Invalid billing interval or amount';
  end if;
  if upper(p_currency) !~ '^[A-Z]{3}$' then
    raise exception 'Currency must be a three-letter ISO code';
  end if;

  insert into private.billing_plans (
    code, name, description, billing_interval, amount, currency, features
  ) values (
    upper(btrim(p_code)), btrim(p_name), nullif(btrim(p_description), ''),
    p_billing_interval, p_amount, upper(p_currency), coalesce(p_features, '{}'::jsonb)
  )
  on conflict (code) do update
    set name = excluded.name,
        description = excluded.description,
        billing_interval = excluded.billing_interval,
        amount = excluded.amount,
        currency = excluded.currency,
        features = excluded.features,
        updated_at = now()
  returning id into v_plan_id;

  insert into private.platform_admin_audit_log (
    actor_auth_user_id, action, target_type, target_id, reason, after_data
  ) values (
    v_auth_user_id, 'billing.plan.saved', 'billing_plan', v_plan_id,
    'Plan created or updated', jsonb_build_object(
      'code', upper(btrim(p_code)), 'name', btrim(p_name),
      'billing_interval', p_billing_interval, 'amount', p_amount,
      'currency', upper(p_currency)
    )
  );
  return v_plan_id;
end;
$function$;

create or replace function public.platform_admin_update_subscription_status(
  p_subscription_id uuid,
  p_status text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_auth_user_id uuid := (select auth.uid());
  v_access_level text;
  v_before jsonb;
begin
  select admin.access_level into v_access_level
  from private.platform_admins admin
  where admin.auth_user_id = v_auth_user_id and admin.is_active;

  if v_access_level is distinct from 'owner' then
    raise exception 'Only the platform owner can change subscription status' using errcode = '42501';
  end if;
  if p_status not in ('trialing', 'active', 'past_due', 'canceled') then
    raise exception 'Unsupported subscription status';
  end if;
  if nullif(btrim(p_reason), '') is null then
    raise exception 'A reason is required for subscription status changes';
  end if;

  select to_jsonb(subscription) into v_before
  from private.tenant_subscriptions subscription
  where subscription.id = p_subscription_id
  for update;

  if v_before is null then
    raise exception 'Subscription was not found';
  end if;

  update private.tenant_subscriptions
  set status = p_status, updated_at = now()
  where id = p_subscription_id;

  insert into private.platform_admin_audit_log (
    actor_auth_user_id, action, target_type, target_id, reason, before_data, after_data
  ) values (
    v_auth_user_id, 'subscription.status.changed', 'subscription',
    p_subscription_id, btrim(p_reason), v_before,
    jsonb_build_object('status', p_status)
  );
end;
$function$;

create or replace function public.platform_admin_update_individual_subscription_status(
  p_subscription_id uuid,
  p_status text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_auth_user_id uuid := (select auth.uid());
  v_access_level text;
  v_before jsonb;
begin
  select admin.access_level into v_access_level
  from private.platform_admins admin
  where admin.auth_user_id = v_auth_user_id and admin.is_active;

  if v_access_level is distinct from 'owner' then
    raise exception 'Only the platform owner can change individual subscription status' using errcode = '42501';
  end if;
  if p_status not in ('trialing', 'active', 'past_due', 'canceled') then
    raise exception 'Unsupported subscription status';
  end if;
  if nullif(btrim(p_reason), '') is null then
    raise exception 'A reason is required for subscription status changes';
  end if;

  select to_jsonb(subscription) into v_before
  from private.individual_subscriptions subscription
  where subscription.id = p_subscription_id
  for update;

  if v_before is null then
    raise exception 'Individual subscription was not found';
  end if;

  update private.individual_subscriptions
  set status = p_status, updated_at = now()
  where id = p_subscription_id;

  insert into private.platform_admin_audit_log (
    actor_auth_user_id, action, target_type, target_id, reason, before_data, after_data
  ) values (
    v_auth_user_id, 'individual_subscription.status.changed', 'individual_subscription',
    p_subscription_id, btrim(p_reason), v_before,
    jsonb_build_object('status', p_status)
  );
end;
$function$;

revoke all on function public.platform_admin_get_console() from public, anon;
revoke all on function public.platform_admin_update_organization_status(uuid, text, text) from public, anon;
revoke all on function public.platform_admin_save_billing_plan(text, text, text, numeric, text, text, jsonb) from public, anon;
revoke all on function public.platform_admin_update_subscription_status(uuid, text, text) from public, anon;
revoke all on function public.platform_admin_update_individual_subscription_status(uuid, text, text) from public, anon;

grant execute on function public.platform_admin_get_console() to authenticated;
grant execute on function public.platform_admin_update_organization_status(uuid, text, text) to authenticated;
grant execute on function public.platform_admin_save_billing_plan(text, text, text, numeric, text, text, jsonb) to authenticated;
grant execute on function public.platform_admin_update_subscription_status(uuid, text, text) to authenticated;
grant execute on function public.platform_admin_update_individual_subscription_status(uuid, text, text) to authenticated;


-- Individual learner subscriptions use the same plan catalogue without
-- forcing individual accounts into the institution tenant model.
create table if not exists private.individual_subscriptions (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null references auth.users(id) on delete restrict,
  plan_id uuid not null references private.billing_plans(id) on delete restrict,
  status text not null default 'trialing'
    check (status in ('trialing', 'active', 'past_due', 'canceled')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  trial_ends_at timestamptz,
  cancel_at_period_end boolean not null default false,
  provider text,
  provider_customer_id text,
  provider_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_subscription_id)
);
create index if not exists individual_subscriptions_user_status_idx
  on private.individual_subscriptions (auth_user_id, status);

alter table private.billing_invoices
  alter column tenant_id drop not null,
  add column if not exists auth_user_id uuid references auth.users(id) on delete restrict,
  add column if not exists individual_subscription_id uuid references private.individual_subscriptions(id) on delete restrict,
  add constraint billing_invoices_single_account_owner_check
    check ((tenant_id is not null) <> (auth_user_id is not null));

alter table private.individual_subscriptions enable row level security;
revoke all on private.individual_subscriptions from public, anon, authenticated;
grant all on private.individual_subscriptions to service_role;

commit;
