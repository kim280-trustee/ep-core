-- Permit authenticated School Admin/academic managers to read the audit
-- records while the existing RLS policy continues to scope rows by organization.
grant select on table public.learning_gradebook_audit_log to authenticated;
