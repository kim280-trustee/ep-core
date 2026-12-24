begin;

create or replace function public.platform_admin_create_individual_subscription(
  p_auth_user_id uuid,
  p_plan_id uuid,
  p_period_start timestamptz,
  p_period_end timestamptz,
  p_trial_ends_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_auth_user_id uuid := (select auth.uid());
  v_access_level text;
  v_subscription_id uuid;
begin
  select admin.access_level into v_access_level
  from private.platform_admins admin
  where admin.auth_user_id = v_auth_user_id and admin.is_active;

  if v_access_level is distinct from 'owner' then
    raise exception 'Only the platform owner can create individual subscriptions' using errcode = '42501';
  end if;
  if p_auth_user_id is null or not exists (select 1 from auth.users where id = p_auth_user_id) then
    raise exception 'A valid individual learner account is required';
  end if;
  if p_period_start is null or p_period_end is null or p_period_end <= p_period_start then
    raise exception 'A valid subscription billing period is required';
  end if;
  if p_trial_ends_at is not null and
     (p_trial_ends_at <= p_period_start or p_trial_ends_at > p_period_end) then
    raise exception 'Trial end must fall inside the subscription period';
  end if;
  if not exists (select 1 from private.billing_plans where id = p_plan_id and is_active) then
    raise exception 'An active billing plan must be selected';
  end if;

  insert into private.individual_subscriptions (
    auth_user_id, plan_id, price_amount, price_currency, status,
    current_period_start, current_period_end, trial_ends_at
  )
  select p_auth_user_id, plan.id, plan.amount, plan.currency,
         case when p_trial_ends_at is not null and p_trial_ends_at > now() then 'trialing' else 'active' end,
         p_period_start, p_period_end, p_trial_ends_at
  from private.billing_plans plan
  where plan.id = p_plan_id and plan.is_active
  returning id into v_subscription_id;

  if v_subscription_id is null then
    raise exception 'The selected billing plan is no longer active';
  end if;

  insert into private.platform_admin_audit_log (
    actor_auth_user_id, action, target_type, target_id, reason, after_data
  ) values (
    v_auth_user_id, 'individual_subscription.created', 'individual_subscription',
    v_subscription_id, 'Individual subscription created by platform owner',
    jsonb_build_object('auth_user_id', p_auth_user_id, 'plan_id', p_plan_id,
      'period_start', p_period_start, 'period_end', p_period_end,
      'trial_ends_at', p_trial_ends_at)
  );
  return v_subscription_id;
end;
$function$;

revoke all on function public.platform_admin_create_individual_subscription(uuid, uuid, timestamptz, timestamptz, timestamptz) from public, anon;
grant execute on function public.platform_admin_create_individual_subscription(uuid, uuid, timestamptz, timestamptz, timestamptz) to authenticated;

-- Replace the draft invoice RPC with a line-item-derived, reason-audited version.
drop function public.platform_admin_create_invoice(uuid, text, text, numeric, numeric, timestamptz, jsonb);

create or replace function public.platform_admin_create_invoice(
  p_tenant_id uuid,
  p_invoice_number text,
  p_currency text,
  p_tax_amount numeric,
  p_due_at timestamptz,
  p_line_items jsonb,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_auth_user_id uuid := (select auth.uid());
  v_access_level text;
  v_invoice_id uuid;
  v_item jsonb;
  v_subtotal numeric(12,2) := 0;
  v_quantity numeric;
  v_unit_amount numeric;
  v_description text;
begin
  select admin.access_level into v_access_level
  from private.platform_admins admin
  where admin.auth_user_id = v_auth_user_id and admin.is_active;

  if v_access_level is distinct from 'owner' then
    raise exception 'Only the platform owner can issue invoices' using errcode = '42501';
  end if;
  if not exists (select 1 from public.tenants where id = p_tenant_id) then
    raise exception 'Institution tenant was not found';
  end if;
  if nullif(btrim(p_invoice_number), '') is null
     or upper(p_currency) !~ '^[A-Z]{3}$'
     or p_tax_amount is null or p_tax_amount < 0
     or p_due_at is null
     or nullif(btrim(p_reason), '') is null then
    raise exception 'Invoice number, ISO currency, non-negative tax, due date and audit reason are required';
  end if;
  if p_line_items is null or jsonb_typeof(p_line_items) <> 'array'
     or jsonb_array_length(p_line_items) = 0 then
    raise exception 'At least one invoice line item is required';
  end if;

  for v_item in select value from jsonb_array_elements(p_line_items)
  loop
    if jsonb_typeof(v_item) <> 'object'
       or nullif(btrim(v_item->>'description'), '') is null
       or coalesce(v_item->>'quantity', '') !~ '^[0-9]+([.][0-9]+)?$'
       or coalesce(v_item->>'unit_amount', '') !~ '^[0-9]+([.][0-9]{1,2})?$' then
      raise exception 'Each invoice line item needs a description, positive quantity and non-negative unit amount';
    end if;
    v_description := btrim(v_item->>'description');
    v_quantity := (v_item->>'quantity')::numeric;
    v_unit_amount := (v_item->>'unit_amount')::numeric;
    if v_quantity <= 0 or v_unit_amount < 0 then
      raise exception 'Invoice quantities must be positive and unit amounts cannot be negative';
    end if;
    v_subtotal := v_subtotal + round(v_quantity * v_unit_amount, 2);
  end loop;

  insert into private.billing_invoices (
    tenant_id, invoice_number, status, currency, subtotal,
    tax_amount, total_amount, due_at, line_items
  ) values (
    p_tenant_id, btrim(p_invoice_number), 'open', upper(p_currency),
    v_subtotal, p_tax_amount, v_subtotal + p_tax_amount, p_due_at, p_line_items
  ) returning id into v_invoice_id;

  insert into private.platform_admin_audit_log (
    actor_auth_user_id, action, target_type, target_id, reason, after_data
  ) values (
    v_auth_user_id, 'invoice.issued', 'invoice', v_invoice_id,
    btrim(p_reason),
    jsonb_build_object('tenant_id', p_tenant_id, 'invoice_number', btrim(p_invoice_number),
      'currency', upper(p_currency), 'subtotal', v_subtotal,
      'tax_amount', p_tax_amount, 'total_amount', v_subtotal + p_tax_amount,
      'due_at', p_due_at, 'line_items', p_line_items)
  );
  return v_invoice_id;
end;
$function$;

revoke all on function public.platform_admin_create_invoice(uuid, text, text, numeric, timestamptz, jsonb, text) from public, anon;
grant execute on function public.platform_admin_create_invoice(uuid, text, text, numeric, timestamptz, jsonb, text) to authenticated;

-- The owner can grant limited operations/support access, but owner elevation
-- remains a trusted SQL Editor bootstrap action and cannot be done in-browser.
create or replace function public.platform_admin_list_admins()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_auth_user_id uuid := (select auth.uid());
  v_access_level text;
  v_admins jsonb;
begin
  select admin.access_level into v_access_level
  from private.platform_admins admin
  where admin.auth_user_id = v_auth_user_id and admin.is_active;

  if v_access_level is distinct from 'owner' then
    raise exception 'Only the platform owner can view administrator access' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'auth_user_id', admin.auth_user_id,
    'access_level', admin.access_level,
    'is_active', admin.is_active,
    'created_at', admin.created_at,
    'updated_at', admin.updated_at
  ) order by admin.created_at), '[]'::jsonb)
  into v_admins
  from private.platform_admins admin;

  return v_admins;
end;
$function$;

create or replace function public.platform_admin_set_admin_access(
  p_auth_user_id uuid,
  p_access_level text,
  p_is_active boolean,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor_id uuid := (select auth.uid());
  v_actor_level text;
  v_before jsonb;
  v_after jsonb;
begin
  select admin.access_level into v_actor_level
  from private.platform_admins admin
  where admin.auth_user_id = v_actor_id and admin.is_active;

  if v_actor_level is distinct from 'owner' then
    raise exception 'Only the platform owner can manage administrator access' using errcode = '42501';
  end if;
  if p_auth_user_id is null or p_auth_user_id = v_actor_id then
    raise exception 'The owner cannot modify their own access through this operation';
  end if;
  if p_access_level is null or p_access_level not in ('operations', 'support') or p_is_active is null then
    raise exception 'Only operations or support access can be assigned here';
  end if;
  if nullif(btrim(p_reason), '') is null then
    raise exception 'A reason is required for administrator access changes';
  end if;
  if not exists (select 1 from auth.users where id = p_auth_user_id) then
    raise exception 'The selected Auth account was not found';
  end if;

  select to_jsonb(admin) into v_before
  from private.platform_admins admin
  where admin.auth_user_id = p_auth_user_id
  for update;

  if v_before is not null and v_before->>'access_level' = 'owner' then
    raise exception 'Owner access can only be changed through the trusted bootstrap procedure';
  end if;

  insert into private.platform_admins (auth_user_id, access_level, is_active)
  values (p_auth_user_id, p_access_level, p_is_active)
  on conflict (auth_user_id) do update
    set access_level = excluded.access_level,
        is_active = excluded.is_active,
        updated_at = now();

  select to_jsonb(admin) into v_after
  from private.platform_admins admin
  where admin.auth_user_id = p_auth_user_id;

  insert into private.platform_admin_audit_log (
    actor_auth_user_id, action, target_type, target_id, reason, before_data, after_data
  ) values (
    v_actor_id, 'platform_admin.access.changed', 'platform_admin',
    p_auth_user_id, btrim(p_reason), v_before, v_after
  );
end;
$function$;

revoke all on function public.platform_admin_list_admins() from public, anon;
revoke all on function public.platform_admin_set_admin_access(uuid, text, boolean, text) from public, anon;
grant execute on function public.platform_admin_list_admins() to authenticated;
grant execute on function public.platform_admin_set_admin_access(uuid, text, boolean, text) to authenticated;

commit;
