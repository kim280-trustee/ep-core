-- Resumable, idempotent central curriculum pack chunks.
-- The legacy importer is callable only by this SECURITY DEFINER wrapper.
create table if not exists public.learning_platform_curriculum_import_chunks (
  import_key text primary key check (length(btrim(import_key)) between 1 and 500),
  curriculum_id uuid not null references public.learning_curricula(id) on delete restrict,
  subject_id uuid not null references public.learning_subjects(id) on delete restrict,
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{32}$'),
  lesson_count integer not null check (lesson_count between 1 and 40),
  question_count integer not null check (question_count >= lesson_count * 3),
  imported_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

alter table public.learning_platform_curriculum_import_chunks enable row level security;
revoke all on public.learning_platform_curriculum_import_chunks from public, anon, authenticated;

-- Evaluation keys are writable/readable only through trusted SECURITY DEFINER
-- functions. API roles must not inherit broad schema-level table grants.
revoke all on public.learning_question_evaluation_keys from public, anon, authenticated;

-- Prevent clients from bypassing idempotency by calling the legacy importer.
revoke all on function public.import_global_learning_pack_chunk(uuid,uuid,jsonb) from public, anon, authenticated;

create or replace function public.import_global_learning_pack_chunk(
  p_curriculum_id uuid,
  p_subject_id uuid,
  p_import_key text,
  p_lessons jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_existing public.learning_platform_curriculum_import_chunks%rowtype;
  v_payload_hash text;
  v_result jsonb;
  v_auth_user_id uuid := (select auth.uid());
begin
  if v_auth_user_id is null then
    raise exception 'Authentication is required';
  end if;
  if p_import_key is null or length(btrim(p_import_key)) not between 1 and 500 then
    raise exception 'A stable import key between 1 and 500 characters is required';
  end if;
  if p_curriculum_id is null or p_subject_id is null then
    raise exception 'A curriculum and subject are required';
  end if;
  if jsonb_typeof(p_lessons) is distinct from 'array'
     or (case when jsonb_typeof(p_lessons) = 'array' then jsonb_array_length(p_lessons) < 1 or jsonb_array_length(p_lessons) > 40 else true end) then
    raise exception 'A pack chunk must contain between 1 and 40 lessons';
  end if;

  v_payload_hash := md5(p_lessons::text);
  perform pg_advisory_xact_lock(hashtextextended(p_import_key, 0));

  select * into v_existing
  from public.learning_platform_curriculum_import_chunks
  where import_key = p_import_key;

  if found then
    if v_existing.curriculum_id <> p_curriculum_id
       or v_existing.subject_id <> p_subject_id
       or v_existing.payload_hash <> v_payload_hash then
      raise exception 'Import key % was already used for a different curriculum, subject or payload. Choose a new pack version key.', p_import_key;
    end if;
    -- Revalidate administrator membership even when acknowledging a retry.
    if not exists (
      select 1 from public.learning_platform_curriculum_admins a
      where a.auth_user_id = v_auth_user_id
    ) then
      raise exception 'Platform curriculum administrator permission is required';
    end if;
    return jsonb_build_object(
      'lessons',v_existing.lesson_count,
      'questions',v_existing.question_count,
      'status','draft',
      'resumed',true
    );
  end if;

  -- The existing importer performs all objective/grade/question validation
  -- and writes the chunk atomically. Any error also rolls back the registry.
  v_result := public.import_global_learning_pack_chunk(
    p_curriculum_id,
    p_subject_id,
    p_lessons
  );

  insert into public.learning_platform_curriculum_import_chunks (
    import_key,curriculum_id,subject_id,payload_hash,lesson_count,question_count,imported_by
  ) values (
    p_import_key,p_curriculum_id,p_subject_id,v_payload_hash,
    (v_result->>'lessons')::integer,
    (v_result->>'questions')::integer,
    v_auth_user_id
  );

  return v_result || jsonb_build_object('resumed',false);
end;
$function$;

revoke all on function public.import_global_learning_pack_chunk(uuid,uuid,text,jsonb) from public, anon;
grant execute on function public.import_global_learning_pack_chunk(uuid,uuid,text,jsonb) to authenticated;
