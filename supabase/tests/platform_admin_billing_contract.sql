-- Local-only contract for the private platform owner and billing foundation.
do $platform_admin_billing_contract$
declare
  v_table text;
  v_definition text;
begin
  if not has_schema_privilege('service_role', 'private', 'USAGE') then
    raise exception 'Service role must have private schema usage for server-side billing/webhook operations';
  end if;

  foreach v_table in array array[
    'private.platform_admins',
    'private.platform_admin_audit_log',
    'private.billing_plans',
    'private.tenant_subscriptions',
    'private.individual_subscriptions',
    'private.billing_invoices',
    'private.billing_webhook_events'
  ] loop
    if to_regclass(v_table) is null then
      raise exception 'Missing private platform/billing table: %', v_table;
    end if;
    if not (select c.relrowsecurity from pg_class c where c.oid = to_regclass(v_table)) then
      raise exception 'RLS must be enabled on %', v_table;
    end if;
    if has_table_privilege('anon', v_table, 'SELECT')
       or has_table_privilege('authenticated', v_table, 'SELECT')
       or has_table_privilege('anon', v_table, 'INSERT')
       or has_table_privilege('authenticated', v_table, 'INSERT')
       or has_table_privilege('anon', v_table, 'UPDATE')
       or has_table_privilege('authenticated', v_table, 'UPDATE')
       or has_table_privilege('anon', v_table, 'DELETE')
       or has_table_privilege('authenticated', v_table, 'DELETE') then
      raise exception 'Browser roles must not access private platform/billing table % directly', v_table;
    end if;
  end loop;

  if has_function_privilege('anon', 'public.platform_admin_get_console()', 'EXECUTE')
     or not has_function_privilege('authenticated', 'public.platform_admin_get_console()', 'EXECUTE') then
    raise exception 'Platform console RPC must be authenticated-only';
  end if;

  if to_regprocedure('public.platform_admin_create_invoice(uuid,text,text,numeric,numeric,timestamp with time zone,jsonb)') is not null then
    raise exception 'Legacy invoice RPC without mandatory audit reason must not remain callable';
  end if;

  foreach v_table in array array[
    'public.platform_admin_get_console()',
    'public.platform_admin_update_organization_status(uuid,text,text)',
    'public.platform_admin_save_billing_plan(text,text,text,numeric,text,text,jsonb)',
    'public.platform_admin_update_subscription_status(uuid,text,text)',
    'public.platform_admin_update_individual_subscription_status(uuid,text,text)',
    'public.platform_admin_create_tenant_subscription(uuid,uuid,timestamp with time zone,timestamp with time zone,timestamp with time zone)',
    'public.platform_admin_create_individual_subscription(uuid,uuid,timestamp with time zone,timestamp with time zone,timestamp with time zone)',
    'public.platform_admin_list_admins()',
    'public.platform_admin_set_admin_access(uuid,text,boolean,text)',
    'public.platform_admin_create_invoice(uuid,text,text,numeric,timestamp with time zone,jsonb,text)',
    'public.platform_admin_create_institution(text,text,text,text,text,text,text)'
  ] loop
    if to_regprocedure(v_table) is null then
      raise exception 'Missing platform admin RPC: %', v_table;
    end if;
    if has_function_privilege('anon', v_table, 'EXECUTE') then
      raise exception 'Anonymous role can execute platform admin RPC %', v_table;
    end if;
    select pg_get_functiondef(to_regprocedure(v_table)) into v_definition;
    if position('auth.uid()' in lower(v_definition)) = 0
       or position('private.platform_admins' in lower(v_definition)) = 0
       or position('search_path=""' in (
         select array_to_string(proconfig, ',')
         from pg_proc where oid = to_regprocedure(v_table)
       )) = 0 then
      raise exception 'Platform admin RPC lacks caller verification, private allow-list lookup, or empty search_path: %', v_table;
    end if;
  end loop;


  select pg_get_functiondef('public.platform_admin_get_console()'::regprocedure)
    into v_definition;
  if position('v_access_level = ''owner''' in v_definition) = 0
     or position('v_access_level in (''owner'', ''operations'')' in v_definition) = 0 then
    raise exception 'Platform console financial and operational data must be scoped by platform admin level';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'organizations'
      and column_name = 'institution_type'
  ) then
    raise exception 'Generic institution_type field is missing';
  end if;


  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.organizations'::regclass
      and conname = 'organizations_status_check'
      and pg_get_constraintdef(oid) like '%pending%'
      and pg_get_constraintdef(oid) like '%suspended%'
      and pg_get_constraintdef(oid) like '%inactive%'
  ) then
    raise exception 'Organization lifecycle must preserve active/inactive and support pending/suspended';
  end if;

  if not exists (
    select 1 from pg_indexes
    where schemaname = 'private'
      and indexname = 'tenant_subscriptions_one_current_per_tenant_idx'
  ) or not exists (
    select 1 from pg_indexes
    where schemaname = 'private'
      and indexname = 'individual_subscriptions_one_current_per_user_idx'
  ) then
    raise exception 'A tenant or individual account can receive duplicate current subscriptions';
  end if;


  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'private' and table_name = 'tenant_subscriptions'
      and column_name = 'price_amount'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema = 'private' and table_name = 'individual_subscriptions'
      and column_name = 'price_currency'
  ) then
    raise exception 'Subscription records must snapshot their contracted price and currency';
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'billing_invoices_single_account_owner_check'
      and conrelid = 'private.billing_invoices'::regclass
  ) then
    raise exception 'Invoice must belong to exactly one institution or individual account';
  end if;
end;
$platform_admin_billing_contract$;

-- Runtime-deny a signed-in account that is not explicitly allow-listed.
begin;
set local role authenticated;
do $platform_admin_non_owner_runtime$
declare
  v_auth_user_id constant text := '00000000-0000-4000-8000-000000000777';
begin
  perform set_config('request.jwt.claim.sub', v_auth_user_id, true);

  begin
    perform public.platform_admin_get_console();
    raise exception 'A normal authenticated account received platform console data';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform public.platform_admin_create_institution(
      'Unauthorized tenant', 'Unauthorized institution', 'UNAUTHORIZED-001',
      'hospital', 'TH', 'THB', 'Asia/Bangkok'
    );
    raise exception 'A normal authenticated account created an institution';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform public.platform_admin_save_billing_plan(
      'UNAUTHORIZED', 'Unauthorized plan', 'monthly', 1, 'THB', null, '{}'::jsonb
    );
    raise exception 'A normal authenticated account created a billing plan';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform public.platform_admin_update_organization_status(
      '00000000-0000-4000-8000-000000000001', 'suspended', 'unauthorized'
    );
    raise exception 'A normal authenticated account changed institution status';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform public.platform_admin_create_tenant_subscription(
      '00000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000002',
      now(), now() + interval '1 month', null
    );
    raise exception 'A normal authenticated account created a subscription';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform public.platform_admin_list_admins();
    raise exception 'A normal authenticated account listed platform administrators';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform public.platform_admin_set_admin_access(
      '00000000-0000-4000-8000-000000000778', 'support', true, 'unauthorized'
    );
    raise exception 'A normal authenticated account changed platform administrator access';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform public.platform_admin_create_individual_subscription(
      '00000000-0000-4000-8000-000000000777',
      '00000000-0000-4000-8000-000000000002',
      now(), now() + interval '1 month', null
    );
    raise exception 'A normal authenticated account created an individual subscription';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform public.platform_admin_create_invoice(
      '00000000-0000-4000-8000-000000000001',
      'UNAUTHORIZED-INVOICE', 'THB', 0, now() + interval '1 day',
      '[{"description":"Test","quantity":1,"unit_amount":1}]'::jsonb, 'unauthorized'
    );
    raise exception 'A normal authenticated account issued an invoice';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform public.platform_admin_update_subscription_status(
      '00000000-0000-4000-8000-000000000001', 'canceled', 'unauthorized'
    );
    raise exception 'A normal authenticated account changed subscription status';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform public.platform_admin_update_individual_subscription_status(
      '00000000-0000-4000-8000-000000000001', 'canceled', 'unauthorized'
    );
    raise exception 'A normal authenticated account changed individual subscription status';
  exception when insufficient_privilege then
    null;
  end;
end;
$platform_admin_non_owner_runtime$;
reset role;
rollback;
