alter table public.exam_definitions
  add column if not exists practice_mail_mode text check (practice_mail_mode in ('sandbox', 'live')),
  add column if not exists practice_department text,
  add column if not exists practice_origin text,
  add column if not exists practice_interview_topics text[] not null default '{}',
  add column if not exists practice_paper_id uuid,
  add column if not exists practice_mail_count integer,
  add column if not exists practice_mail_queued_at timestamptz;

create index if not exists exam_definitions_practice_pending_idx
  on public.exam_definitions (status, created_at)
  where practice_mail_mode is not null and practice_mail_queued_at is null;

create or replace function public.publish_placement_practice_pack(p_exam_id uuid, p_paper_id uuid, p_topics text[])
returns boolean language plpgsql set search_path = '' as $$
declare
  exam public.exam_definitions%rowtype;
begin
  select * into exam from public.exam_definitions where id = p_exam_id for update;
  if not found or exam.practice_mail_mode is null then return false; end if;
  if exam.status = 'published' then return coalesce(exam.practice_paper_id = p_paper_id, false); end if;
  if exam.status <> 'review' or coalesce(cardinality(p_topics), 0) = 0 then return false; end if;

  update public.papers set status = 'published', published_at = now(), reviewed_by = exam.created_by
  where id = p_paper_id and exam_id = p_exam_id and status = 'review'
    and exists (select 1 from public.paper_questions where paper_id = p_paper_id);
  if not found then return false; end if;

  update public.exam_definitions set status = 'published', practice_paper_id = p_paper_id,
    practice_interview_topics = p_topics, error_message = null where id = p_exam_id;
  return true;
end $$;

revoke all on function public.publish_placement_practice_pack(uuid, uuid, text[]) from public, anon, authenticated;
grant execute on function public.publish_placement_practice_pack(uuid, uuid, text[]) to service_role;
