-- Close two SECURITY DEFINER helper gaps exposed by the production-wide
-- security contract. These changes affect only function configuration and
-- EXECUTE privileges; trigger/RLS call paths remain intact.

begin;

-- Trigger functions execute as part of the triggering statement and do not
-- require callers to hold EXECUTE on the trigger function itself.
alter function private.enforce_learning_project_submission_file_limit()
  set search_path = '';
revoke all on function private.enforce_learning_project_submission_file_limit()
  from public, anon, authenticated;

-- This helper is called by assignment-target authorization policies. Keep it
-- available to authenticated policy evaluation, but never to anonymous users.
alter function private.learning_assignment_target_assignment_matches_org(uuid, uuid)
  set search_path = '';
revoke all on function private.learning_assignment_target_assignment_matches_org(uuid, uuid)
  from public, anon;
grant execute on function private.learning_assignment_target_assignment_matches_org(uuid, uuid)
  to authenticated;

commit;
