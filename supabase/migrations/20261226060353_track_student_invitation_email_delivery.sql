-- Record successful invitation-email delivery so managers only retry failed deliveries.
begin;

alter table public.learning_student_invitations
  add column if not exists email_sent_at timestamptz;

commit;
