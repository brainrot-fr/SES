-- Recovered verbatim from the live project's migration history
-- (supabase_migrations.schema_migrations, version 20261201040000).
-- It was applied to the database but never committed to any branch.

create policy "Members can read same-gender social profiles"
  on public.social_profiles as restrictive for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.can_view_post_by_gender(user_id)
  );

create or replace function public.enforce_post_media_ownership()
returns trigger
language plpgsql
security definer
set search_path = ''
set row_security = off
as $$
declare
  v_gender text;
  v_prefix text;
begin
  if new.media_public_id is null then
    return new;
  end if;

  select profiles.onboarding_gender
  into v_gender
  from public.profiles
  where profiles.id = new.author_id;

  if v_gender is null or v_gender not in ('female', 'male') then
    raise exception 'Post author must have a valid onboarding gender to attach media.';
  end if;

  if new.media_type is null or new.media_type not in ('image', 'video') then
    raise exception 'Post media type must be image or video.';
  end if;

  v_prefix := 'ses-posts/' || v_gender || '/' || new.author_id::text || '/';
  if not pg_catalog.starts_with(new.media_public_id, v_prefix)
    or new.media_public_id ~ '(^|/)[.][.](/|$)' then
    raise exception 'Post media must belong to its author and must not contain parent-directory segments.';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_post_media_ownership()
  from public, anon, authenticated;

drop trigger if exists posts_enforce_media_ownership on public.posts;
create trigger posts_enforce_media_ownership
before insert or update on public.posts
for each row execute function public.enforce_post_media_ownership();

delete from public.verification_requests
where not exists (
  select 1
  from auth.users
  where users.id = verification_requests.user_id
);

alter table public.verification_requests
  add constraint verification_requests_user_id_fkey
  foreign key (user_id)
  references auth.users(id)
  on delete cascade;
