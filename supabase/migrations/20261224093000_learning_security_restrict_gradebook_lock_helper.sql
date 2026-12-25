-- The gradebook scope lock performs no privileged reads or writes. It is
-- called from SECURITY DEFINER gradebook RPCs and their mutation triggers;
-- API users must not be able to invoke it directly with arbitrary lock keys.
begin;

alter function public.learning_lock_gradebook_scope(uuid, uuid, uuid)
  security invoker
  set search_path = '';

revoke all on function public.learning_lock_gradebook_scope(uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.learning_lock_gradebook_scope(uuid, uuid, uuid)
  to service_role;

commit;
