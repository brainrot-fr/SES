alter table public.profiles
  add column verification_status text not null default 'unsubmitted'
    check (verification_status in ('unsubmitted', 'pending', 'approved', 'rejected', 'banned')),
  add column banned_at timestamptz,
  add column ban_reason text,
  add column banned_by uuid;

revoke insert, update on table public.profiles from authenticated;
grant insert (id, onboarding_gender, follower_confirmed, country_code, onboarding_completed_at)
  on table public.profiles to authenticated;
grant update (onboarding_gender, follower_confirmed, country_code, onboarding_completed_at)
  on table public.profiles to authenticated;

create or replace function public.prevent_completed_profile_identity_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.onboarding_gender is distinct from old.onboarding_gender
    and old.verification_status not in ('unsubmitted', 'rejected') then
    raise exception 'Gender cannot be changed while verification is pending, approved, or banned.';
  end if;

  if old.onboarding_completed_at is not null and (
    new.onboarding_completed_at is distinct from old.onboarding_completed_at
    or new.follower_confirmed is distinct from old.follower_confirmed
  ) then
    raise exception 'Completed onboarding fields cannot be changed.';
  end if;

  return new;
end;
$$;

create or replace function public.is_approved_member()
returns boolean
language sql
stable
security definer
set search_path = ''
set row_security = off
as $$
  select exists (
    select 1
    from public.profiles
    where profiles.id = (select auth.uid())
      and profiles.verification_status = 'approved'
  );
$$;

create or replace function public.can_view_post_by_gender(p_author_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
set row_security = off
as $$
  select exists (
    select 1
    from public.profiles as viewer
    join public.profiles as author on author.id = p_author_id
    where viewer.id = (select auth.uid())
      and viewer.verification_status = 'approved'
      and author.verification_status = 'approved'
      and viewer.onboarding_gender in ('female', 'male')
      and author.onboarding_gender = viewer.onboarding_gender
  );
$$;

create policy "Approved members can insert posts"
  on public.posts as restrictive for insert to authenticated
  with check (public.is_approved_member());
create policy "Approved members can insert post comments"
  on public.post_comments as restrictive for insert to authenticated
  with check (public.is_approved_member());
create policy "Approved members can insert post likes"
  on public.post_likes as restrictive for insert to authenticated
  with check (public.is_approved_member());
create policy "Approved members can insert post views"
  on public.post_views as restrictive for insert to authenticated
  with check (public.is_approved_member());
create policy "Approved members can insert post shares"
  on public.post_shares as restrictive for insert to authenticated
  with check (public.is_approved_member());
create policy "Approved members can insert follows"
  on public.user_follows as restrictive for insert to authenticated
  with check (public.is_approved_member());
create policy "Approved members can insert post reports"
  on public.post_reports as restrictive for insert to authenticated
  with check (public.is_approved_member());
create policy "Approved members can insert post blocks"
  on public.post_blocks as restrictive for insert to authenticated
  with check (public.is_approved_member());
create policy "Only approved members can read social profiles"
  on public.social_profiles as restrictive for select to authenticated
  using (public.is_approved_member() or user_id = (select auth.uid()));

create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  gender text check (gender in ('girl', 'boy')),
  created_at timestamptz not null default now()
);

create table public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  claimed_gender text not null,
  code text not null,
  photo_path text,
  status text not null default 'draft'
    check (status in ('draft', 'pending', 'approved', 'rejected', 'expired')),
  reviewer_id uuid,
  rejection_reason text
    check (rejection_reason in ('photo_unclear', 'paper_text_wrong', 'gender_mismatch', 'other')),
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  photo_deleted_at timestamptz
);

create unique index verification_requests_one_pending_per_user_idx
  on public.verification_requests (user_id)
  where status = 'pending';

create table public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null,
  action text not null,
  target_user_id uuid,
  target_post_id uuid,
  reason text,
  created_at timestamptz not null default now()
);

alter table public.admins enable row level security;
alter table public.verification_requests enable row level security;
alter table public.moderation_actions enable row level security;

revoke all on table public.admins, public.verification_requests, public.moderation_actions
  from public, anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'verification',
  'verification',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']::text[]
);

create policy "Users can upload their own verification photos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'verification'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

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

create or replace function public.create_verification_request()
returns table (id uuid, code text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles%rowtype;
  v_request_id uuid;
  v_code text;
  v_recent_count bigint;
begin
  if (select auth.uid()) is null then
    raise exception 'Not signed in';
  end if;

  select profiles.*
  into v_profile
  from public.profiles
  where profiles.id = (select auth.uid())
  for update;

  if not found then
    raise exception 'Profile not found';
  end if;
  if v_profile.onboarding_completed_at is null then
    raise exception 'Onboarding must be complete before verification';
  end if;
  if v_profile.verification_status not in ('unsubmitted', 'rejected') then
    raise exception 'Profile is not eligible for verification';
  end if;

  select count(*)
  into v_recent_count
  from public.verification_requests
  where verification_requests.user_id = v_profile.id
    and verification_requests.created_at >= pg_catalog.now() - interval '24 hours';

  if v_recent_count >= 3 then
    raise exception 'Verification request limit reached';
  end if;

  v_code := pg_catalog.upper(
    pg_catalog.substr(
      pg_catalog.md5(pg_catalog.random()::text || pg_catalog.clock_timestamp()::text),
      1,
      6
    )
  );

  insert into public.verification_requests (user_id, claimed_gender, code)
  values (v_profile.id, v_profile.onboarding_gender, v_code)
  returning verification_requests.id into v_request_id;

  return query select v_request_id, v_code;
end;
$$;

create or replace function public.submit_verification(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_request public.verification_requests%rowtype;
  v_profile public.profiles%rowtype;
  v_photo_path text;
begin
  if v_user_id is null then
    raise exception 'Not signed in';
  end if;

  select verification_requests.*
  into v_request
  from public.verification_requests
  where verification_requests.id = p_request_id
    and verification_requests.user_id = v_user_id
    and verification_requests.status = 'draft'
  for update;

  if not found then
    raise exception 'Draft verification request not found';
  end if;

  select profiles.*
  into v_profile
  from public.profiles
  where profiles.id = v_user_id
  for update;

  if not found
    or v_profile.onboarding_completed_at is null
    or v_profile.verification_status not in ('unsubmitted', 'rejected') then
    raise exception 'Profile is not eligible to submit verification';
  end if;
  if v_request.claimed_gender is distinct from v_profile.onboarding_gender then
    raise exception 'Profile gender changed after the draft was created';
  end if;

  v_photo_path := v_user_id::text || '/' || p_request_id::text || '.jpg';

  if not exists (
    select 1
    from storage.objects
    where storage.objects.bucket_id = 'verification'
      and storage.objects.name = v_photo_path
  ) then
    raise exception 'Verification photo not found';
  end if;

  update public.verification_requests
  set status = 'pending',
      submitted_at = pg_catalog.now(),
      photo_path = v_photo_path
  where verification_requests.id = p_request_id;

  update public.profiles
  set verification_status = 'pending'
  where profiles.id = v_user_id;
end;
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

  -- Admin genders use girl/boy; profiles use female/male.
  if v_admin_gender is distinct from (
    case v_request.claimed_gender
      when 'female' then 'girl'
      when 'male' then 'boy'
      else null
    end
  ) then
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

  -- Admin genders use girl/boy; profiles use female/male.
  if v_admin_gender is distinct from (
    case v_target_gender
      when 'female' then 'girl'
      when 'male' then 'boy'
      else null
    end
  ) then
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

revoke all on function public.is_approved_member() from public, anon;
revoke all on function public.am_i_admin() from public, anon;
revoke all on function public.create_verification_request() from public, anon;
revoke all on function public.submit_verification(uuid) from public, anon;
revoke all on function public.review_verification(uuid, uuid, text, text)
  from public, anon, authenticated;
revoke all on function public.ban_user(uuid, uuid, text)
  from public, anon, authenticated;

grant execute on function public.is_approved_member() to authenticated;
grant execute on function public.am_i_admin() to authenticated;
grant execute on function public.create_verification_request() to authenticated;
grant execute on function public.submit_verification(uuid) to authenticated;
grant execute on function public.review_verification(uuid, uuid, text, text) to service_role;
grant execute on function public.ban_user(uuid, uuid, text) to service_role;
