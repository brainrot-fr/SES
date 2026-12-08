alter table public.admins
  drop constraint if exists admins_gender_check;

update public.admins
set gender = case gender
  when 'girl' then 'female'
  when 'boy' then 'male'
  else gender
end
where gender in ('girl', 'boy');

alter table public.admins
  add constraint admins_gender_check
  check (gender in ('female', 'male'));

create or replace function public.am_i_admin()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select admins.gender
  from public.admins
  where admins.user_id = (select auth.uid());
$$;

create or replace function public.review_verification(
  p_request_id uuid,
  p_admin_id uuid,
  p_decision text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.verification_requests%rowtype;
  v_admin_gender text;
  v_profile_gender text;
begin
  if p_decision is null or p_decision not in ('approved', 'rejected') then
    raise exception 'Invalid verification decision';
  end if;

  select verification_requests.*
  into v_request
  from public.verification_requests
  where verification_requests.id = p_request_id
    and verification_requests.status = 'pending'
  for update;

  if not found then
    raise exception 'Pending verification request not found';
  end if;
  if p_admin_id = v_request.user_id then
    raise exception 'Admins cannot review their own request';
  end if;

  select admins.gender
  into v_admin_gender
  from public.admins
  where admins.user_id = p_admin_id;

  if not found then
    raise exception 'Admin not found';
  end if;

  select profiles.onboarding_gender
  into v_profile_gender
  from public.profiles
  where profiles.id = v_request.user_id
  for update;

  if not found then
    raise exception 'Requester profile not found';
  end if;
  if v_profile_gender is distinct from v_request.claimed_gender then
    raise exception 'Requester gender no longer matches the claimed gender';
  end if;

  if v_admin_gender is distinct from v_profile_gender then
    raise exception 'Admin and requester genders do not match';
  end if;

  update public.verification_requests
  set status = p_decision,
      reviewer_id = p_admin_id,
      reviewed_at = pg_catalog.now(),
      rejection_reason = case when p_decision = 'rejected' then p_reason else null end
  where verification_requests.id = p_request_id;

  update public.profiles
  set verification_status = p_decision
  where profiles.id = v_request.user_id;

  insert into public.moderation_actions (
    admin_id,
    action,
    target_user_id,
    reason
  )
  values (
    p_admin_id,
    'verification_' || p_decision,
    v_request.user_id,
    p_reason
  );
end;
$$;

create or replace function public.ban_user(
  p_admin_id uuid,
  p_target_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_gender text;
  v_target_gender text;
  v_target_is_admin boolean;
begin
  select admins.gender
  into v_admin_gender
  from public.admins
  where admins.user_id = p_admin_id;

  if not found then
    raise exception 'Admin not found';
  end if;

  select exists (
    select 1
    from public.admins
    where admins.user_id = p_target_id
  )
  into v_target_is_admin;

  if v_target_is_admin then
    raise exception 'Admins cannot be banned';
  end if;

  select profiles.onboarding_gender
  into v_target_gender
  from public.profiles
  where profiles.id = p_target_id
  for update;

  if not found then
    raise exception 'Target profile not found';
  end if;

  if v_admin_gender is distinct from v_target_gender then
    raise exception 'Admin and target genders do not match';
  end if;

  update public.profiles
  set verification_status = 'banned',
      banned_at = pg_catalog.now(),
      ban_reason = p_reason,
      banned_by = p_admin_id
  where profiles.id = p_target_id;

  insert into public.moderation_actions (
    admin_id,
    action,
    target_user_id,
    reason
  )
  values (
    p_admin_id,
    'user_banned',
    p_target_id,
    p_reason
  );
end;
$$;

drop policy if exists "Users can create their own posts" on public.posts;
create policy "Users can create their own posts"
  on public.posts for insert to authenticated
  with check (author_id = (select auth.uid()));

drop policy if exists "Users can update their own posts" on public.posts;
create policy "Users can update their own posts"
  on public.posts for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));

drop policy if exists "Users can reply to comments" on public.post_comments;
create policy "Users can reply to comments"
  on public.post_comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (select 1 from public.posts where posts.id = post_comments.post_id)
    and (
      reply_to_id is null
      or public.comment_parent_matches_post(reply_to_id, post_id)
    )
  );

create or replace function public.set_social_author_display_name()
returns trigger
language plpgsql
security definer
set search_path = ''
set row_security = off
as $$
begin
  select nullif(social_profiles.display_name, '')
  into new.author_display_name
  from public.social_profiles
  where social_profiles.user_id = new.author_id;

  new.author_display_name := coalesce(new.author_display_name, 'Community member');
  return new;
end;
$$;

revoke all on function public.set_social_author_display_name() from public, anon, authenticated;

drop trigger if exists posts_set_social_author_display_name on public.posts;
create trigger posts_set_social_author_display_name
before insert or update on public.posts
for each row execute function public.set_social_author_display_name();

drop trigger if exists post_comments_set_social_author_display_name on public.post_comments;
create trigger post_comments_set_social_author_display_name
before insert or update on public.post_comments
for each row execute function public.set_social_author_display_name();

do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke execute on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end;
$$;

create table public.media_upload_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  resource_type text not null check (resource_type in ('image', 'video')),
  created_at timestamptz not null default now()
);

create index media_upload_log_user_created_at_idx
  on public.media_upload_log (user_id, created_at desc);

alter table public.media_upload_log enable row level security;
revoke all privileges on table public.media_upload_log from public, anon, authenticated;
