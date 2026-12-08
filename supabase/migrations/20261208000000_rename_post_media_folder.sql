-- The app is now Musaddiqeen: post media lives under musaddiqeen-posts/<gender>/<author>/
-- instead of ses-posts/... Same rules as 20261201040000, new folder prefix.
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

  v_prefix := 'musaddiqeen-posts/' || v_gender || '/' || new.author_id::text || '/';
  if not pg_catalog.starts_with(new.media_public_id, v_prefix)
    or new.media_public_id ~ '(^|/)[.][.](/|$)' then
    raise exception 'Post media must belong to its author and must not contain parent-directory segments.';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_post_media_ownership()
  from public, anon, authenticated;
