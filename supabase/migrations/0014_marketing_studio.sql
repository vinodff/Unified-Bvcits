alter table public.campaigns
  add column if not exists studio_review_version integer check (studio_review_version >= 0);

-- Hosted Supabase supplies Storage. The local Docker demo uses filesystem media.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public)
    values ('marketing-studio', 'marketing-studio', false)
    on conflict (id) do nothing;
  end if;
end $$;
