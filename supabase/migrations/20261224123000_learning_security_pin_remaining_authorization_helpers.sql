-- Pin the remaining assignment and identity authorization helpers to an empty
-- search_path. Their bodies use schema-qualified relations and auth.uid(), so
-- this does not change authorization logic or the existing API grants.

begin;

alter function private.learning_assignment_visible(uuid)
  set search_path = '';

alter function private.learning_student_has_assignment_target(uuid, uuid)
  set search_path = '';

alter function public.get_current_user_permissions()
  set search_path = '';

alter function public.has_permission(text)
  set search_path = '';

commit;
