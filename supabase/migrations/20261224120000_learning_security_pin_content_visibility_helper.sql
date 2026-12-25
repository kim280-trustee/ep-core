-- Pin the student content-visibility helper to a safe, empty search_path.
-- Every relation and helper is schema-qualified so the function remains
-- deterministic without relying on caller-controlled object resolution.

begin;

create or replace function private.learning_content_visible(target_content_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.learning_assignment_items as ai
    join public.learning_assignments as a
      on a.id = ai.assignment_id
    where ai.content_item_id = target_content_id
      and a.status = 'published'
      and private.learning_assignment_visible(a.id)
  );
$function$;

revoke all on function private.learning_content_visible(uuid)
  from public, anon;
grant execute on function private.learning_content_visible(uuid)
  to authenticated;

commit;
