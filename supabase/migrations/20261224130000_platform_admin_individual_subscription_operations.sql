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

commit;
