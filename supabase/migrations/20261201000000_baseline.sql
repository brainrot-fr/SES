create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  onboarding_gender text check (onboarding_gender is null or onboarding_gender in ('female', 'male')),
  follower_confirmed boolean not null default false,
  country_code text check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  onboarding_completed_at timestamptz,
  constraint profiles_onboarding_completion_check check (
    onboarding_completed_at is null
    or (onboarding_gender in ('female', 'male') and follower_confirmed)
  )
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete cascade,
  author_display_name text not null default 'Community member',
  body text not null default '',
  media_url text,
  media_type text,
  media_public_id text,
  media_format text,
  media_width integer,
  media_height integer,
  media_bytes bigint,
  media_alt text,
  topics text[] not null default '{}',
  created_at timestamptz not null default now(),
  constraint posts_media_url_cloudinary_check
    check (media_url is null or media_url like 'https://res.cloudinary.com/%')
);

create table public.post_likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  author_display_name text not null default 'Community member',
  body text not null check (char_length(trim(body)) between 1 and 1000),
  reply_to_id uuid references public.post_comments(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.post_views (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.post_shares (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint post_shares_post_user_key unique (post_id, user_id)
);

create table public.user_follows (
  follower_id uuid not null references auth.users(id) on delete cascade,
  followed_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  constraint user_follows_not_self check (follower_id <> followed_id)
);

create table public.social_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) between 2 and 40),
  avatar_url text,
  updated_at timestamptz not null default now()
);

create table public.post_reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (reason in ('spam', 'harassment', 'inappropriate')),
  created_at timestamptz not null default now(),
  constraint post_reports_post_reporter_key unique (post_id, reporter_id)
);

create table public.post_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint post_blocks_not_self check (blocker_id <> blocked_id)
);

create table public.reel_prefs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  preferences jsonb not null default '{}'::jsonb check (jsonb_typeof(preferences) = 'object'),
  updated_at timestamptz not null default now()
);

create table public.device_tokens (
  token text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null default 'android',
  timezone text not null default 'UTC',
  lang text not null default 'en' check (lang in ('en', 'ur')),
  slots_per_day integer not null default 7 check (slots_per_day between 0 and 7),
  last_sent_key text,
  updated_at timestamptz not null default now()
);

create index posts_created_at_id_idx on public.posts (created_at desc, id desc);
create index posts_author_created_at_id_idx on public.posts (author_id, created_at desc, id desc);
create index post_comments_post_created_at_idx on public.post_comments (post_id, created_at);
create index post_comments_reply_to_idx on public.post_comments (reply_to_id, created_at);
create index post_comments_author_created_at_idx on public.post_comments (author_id, created_at desc);
create index post_shares_user_id_idx on public.post_shares (user_id);
create index user_follows_followed_id_idx on public.user_follows (followed_id, follower_id);
create index user_follows_follower_id_idx on public.user_follows (follower_id, followed_id);
create index post_reports_post_created_at_idx on public.post_reports (post_id, created_at desc);
create index post_reports_reporter_created_at_idx on public.post_reports (reporter_id, created_at desc);
create index post_blocks_blocked_id_idx on public.post_blocks (blocked_id, blocker_id);
create index device_tokens_user_id_idx on public.device_tokens (user_id);

alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;
alter table public.post_views enable row level security;
alter table public.post_shares enable row level security;
alter table public.user_follows enable row level security;
alter table public.social_profiles enable row level security;
alter table public.post_reports enable row level security;
alter table public.post_blocks enable row level security;
alter table public.reel_prefs enable row level security;
alter table public.device_tokens enable row level security;

revoke all on table public.profiles, public.posts, public.post_likes, public.post_comments,
  public.post_views, public.post_shares, public.user_follows, public.social_profiles,
  public.post_reports, public.post_blocks, public.reel_prefs, public.device_tokens
from anon, authenticated;

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.posts to authenticated;
grant select, insert, delete on public.post_likes to authenticated;
grant select, insert, delete on public.post_comments to authenticated;
grant select, insert on public.post_views to authenticated;
grant select, insert on public.post_shares to authenticated;
grant select, insert, delete on public.user_follows to authenticated;
grant select, insert, update on public.social_profiles to authenticated;
grant insert on public.post_reports to authenticated;
grant select, insert, delete on public.post_blocks to authenticated;
grant select, insert, update, delete on public.reel_prefs to authenticated;
revoke all on table public.device_tokens from anon, authenticated;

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
      and viewer.onboarding_gender in ('female', 'male')
      and author.onboarding_gender = viewer.onboarding_gender
  );
$$;

create or replace function public.comment_parent_matches_post(p_parent_id uuid, p_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
set row_security = off
as $$
  select exists (
    select 1
    from public.post_comments as parent
    where parent.id = p_parent_id
      and parent.post_id = p_post_id
  );
$$;

create or replace function public.get_reel_engagement(p_post_ids uuid[])
returns table (
  post_id uuid,
  like_count bigint,
  comment_count bigint,
  liked_by_me boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    requested.post_id,
    coalesce(likes.like_count, 0),
    coalesce(comments.comment_count, 0),
    coalesce(likes.liked_by_me, false)
  from unnest(p_post_ids) with ordinality as requested(post_id, ordinal)
  left join lateral (
    select
      count(*) as like_count,
      bool_or(post_likes.user_id = (select auth.uid())) as liked_by_me
    from public.post_likes
    where post_likes.post_id = requested.post_id
  ) as likes on true
  left join lateral (
    select count(*) as comment_count
    from public.post_comments
    where post_comments.post_id = requested.post_id
  ) as comments on true
  order by requested.ordinal;
$$;

create or replace function public.get_social_engagement(p_post_ids uuid[])
returns table (
  post_id uuid,
  like_count bigint,
  comment_count bigint,
  liked_by_me boolean,
  view_count bigint,
  share_count bigint,
  is_following boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    requested.post_id,
    coalesce(likes.like_count, 0),
    coalesce(comments.comment_count, 0),
    coalesce(likes.liked_by_me, false),
    coalesce(views.view_count, 0),
    coalesce(shares.share_count, 0),
    coalesce(follows.is_following, false)
  from unnest(p_post_ids) with ordinality as requested(post_id, ordinal)
  join public.posts as posts on posts.id = requested.post_id
  left join lateral (
    select
      count(*) as like_count,
      bool_or(post_likes.user_id = (select auth.uid())) as liked_by_me
    from public.post_likes
    where post_likes.post_id = requested.post_id
  ) as likes on true
  left join lateral (
    select count(*) as comment_count
    from public.post_comments
    where post_comments.post_id = requested.post_id
  ) as comments on true
  left join lateral (
    select count(*) as view_count
    from public.post_views
    where post_views.post_id = requested.post_id
  ) as views on true
  left join lateral (
    select count(*) as share_count
    from public.post_shares
    where post_shares.post_id = requested.post_id
  ) as shares on true
  left join lateral (
    select exists (
      select 1
      from public.user_follows
      where user_follows.follower_id = (select auth.uid())
        and user_follows.followed_id = posts.author_id
    ) as is_following
  ) as follows on true
  where (select auth.uid()) is not null
    and public.can_view_post_by_gender(posts.author_id)
    and not exists (
      select 1
      from public.post_blocks
      where (post_blocks.blocker_id = (select auth.uid()) and post_blocks.blocked_id = posts.author_id)
         or (post_blocks.blocker_id = posts.author_id and post_blocks.blocked_id = (select auth.uid()))
    )
  order by requested.ordinal;
$$;

create or replace function public.register_device_token(
  p_token text,
  p_timezone text,
  p_lang text,
  p_slots_per_day integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Not signed in';
  end if;
  if char_length(p_token) not between 20 and 4096 then
    raise exception 'Invalid token';
  end if;
  if p_slots_per_day is null or p_slots_per_day not between 0 and 7 then
    raise exception 'Invalid reminder slot count';
  end if;

  insert into public.device_tokens (token, user_id, timezone, lang, slots_per_day, updated_at)
  values (
    p_token,
    (select auth.uid()),
    coalesce(nullif(p_timezone, ''), 'UTC'),
    case when p_lang = 'ur' then 'ur' else 'en' end,
    p_slots_per_day,
    now()
  )
  on conflict (token) do update
    set user_id = excluded.user_id,
        timezone = excluded.timezone,
        lang = excluded.lang,
        slots_per_day = excluded.slots_per_day,
        updated_at = now();
end;
$$;

create or replace function public.unregister_device_token(p_token text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.device_tokens
  where token = p_token
    and user_id = (select auth.uid());
$$;

create or replace function public.set_naql_reminder_slots(p_slots_per_day integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Not signed in';
  end if;
  if p_slots_per_day is null or p_slots_per_day not between 0 and 7 then
    raise exception 'Invalid reminder slot count';
  end if;

  update public.device_tokens
  set slots_per_day = p_slots_per_day,
      updated_at = now()
  where user_id = (select auth.uid());
end;
$$;

create or replace function public.create_social_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  metadata_name text;
begin
  metadata_name := nullif(btrim(coalesce(
    new.raw_user_meta_data ->> 'display_name',
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    ''
  )), '');

  insert into public.social_profiles (user_id, display_name, avatar_url)
  values (
    new.id,
    case
      when char_length(metadata_name) between 2 and 40 then metadata_name
      else 'Community member'
    end,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'avatar_url', ''),
      nullif(new.raw_user_meta_data ->> 'picture', '')
    )
  );
  return new;
end;
$$;

create or replace function public.prevent_completed_profile_identity_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.onboarding_completed_at is not null and (
    new.onboarding_gender is distinct from old.onboarding_gender
    or new.follower_confirmed is distinct from old.follower_confirmed
  ) then
    raise exception 'Completed onboarding identity fields cannot be changed.';
  end if;
  return new;
end;
$$;

create trigger auth_user_created_social_profile
after insert on auth.users
for each row execute function public.create_social_profile_for_new_user();

create trigger profiles_prevent_completed_identity_changes
before update on public.profiles
for each row execute function public.prevent_completed_profile_identity_changes();

revoke all on function public.can_view_post_by_gender(uuid) from public, anon;
revoke all on function public.comment_parent_matches_post(uuid, uuid) from public, anon;
revoke all on function public.get_reel_engagement(uuid[]) from public, anon;
revoke all on function public.get_social_engagement(uuid[]) from public, anon;
revoke all on function public.register_device_token(text, text, text, integer) from public, anon;
revoke all on function public.unregister_device_token(text) from public, anon;
revoke all on function public.set_naql_reminder_slots(integer) from public, anon;
revoke all on function public.create_social_profile_for_new_user() from public, anon, authenticated;
revoke all on function public.prevent_completed_profile_identity_changes() from public, anon, authenticated;

grant execute on function public.can_view_post_by_gender(uuid) to authenticated;
grant execute on function public.comment_parent_matches_post(uuid, uuid) to authenticated;
grant execute on function public.get_reel_engagement(uuid[]) to authenticated;
grant execute on function public.get_social_engagement(uuid[]) to authenticated;
grant execute on function public.register_device_token(text, text, text, integer) to authenticated;
grant execute on function public.unregister_device_token(text) to authenticated;
grant execute on function public.set_naql_reminder_slots(integer) to authenticated;

create policy "Users can read their own account profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy "Account profile data is private"
  on public.profiles as restrictive for select to anon, authenticated
  using (id = (select auth.uid()));
create policy "Users can create their own account profile"
  on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy "Users can update their own account profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "Authenticated users can read same-gender posts"
  on public.posts for select to authenticated
  using (public.can_view_post_by_gender(author_id));
create policy "Posts are visible only to same-gender viewers"
  on public.posts as restrictive for select to authenticated
  using (public.can_view_post_by_gender(author_id));
create policy "Posts are hidden between blocked users"
  on public.posts as restrictive for select to authenticated
  using (
    not exists (
      select 1
      from public.post_blocks
      where (post_blocks.blocker_id = (select auth.uid()) and post_blocks.blocked_id = posts.author_id)
         or (post_blocks.blocker_id = posts.author_id and post_blocks.blocked_id = (select auth.uid()))
    )
  );
create policy "Users can create their own posts"
  on public.posts for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and author_display_name = coalesce(
      nullif((select auth.jwt() -> 'user_metadata' ->> 'display_name'), ''),
      nullif((select auth.jwt() -> 'user_metadata' ->> 'full_name'), ''),
      nullif((select auth.jwt() -> 'user_metadata' ->> 'name'), ''),
      'Community member'
    )
  );
create policy "Users can update their own posts"
  on public.posts for update to authenticated
  using (author_id = (select auth.uid()))
  with check (
    author_id = (select auth.uid())
    and author_display_name = coalesce(
      nullif((select auth.jwt() -> 'user_metadata' ->> 'display_name'), ''),
      nullif((select auth.jwt() -> 'user_metadata' ->> 'full_name'), ''),
      nullif((select auth.jwt() -> 'user_metadata' ->> 'name'), ''),
      'Community member'
    )
  );
create policy "Users can delete their own posts"
  on public.posts for delete to authenticated
  using (author_id = (select auth.uid()));

create policy "Authenticated users can read post likes"
  on public.post_likes for select to authenticated
  using (true);
create policy "Post likes follow post visibility"
  on public.post_likes as restrictive for select to authenticated
  using (exists (select 1 from public.posts where posts.id = post_likes.post_id));
create policy "Users can like visible posts as themselves"
  on public.post_likes for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.posts where posts.id = post_likes.post_id)
  );
create policy "Users can remove their own post likes"
  on public.post_likes for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "Authenticated users can read post comments"
  on public.post_comments for select to authenticated
  using (true);
create policy "Post comments follow post visibility"
  on public.post_comments as restrictive for select to authenticated
  using (exists (select 1 from public.posts where posts.id = post_comments.post_id));
create policy "Users can reply to comments"
  on public.post_comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and author_display_name = coalesce(
      nullif((select auth.jwt() -> 'user_metadata' ->> 'display_name'), ''),
      nullif((select auth.jwt() -> 'user_metadata' ->> 'full_name'), ''),
      nullif((select auth.jwt() -> 'user_metadata' ->> 'name'), ''),
      'Community member'
    )
    and exists (select 1 from public.posts where posts.id = post_comments.post_id)
    and (
      reply_to_id is null
      or public.comment_parent_matches_post(reply_to_id, post_id)
    )
  );
create policy "Users can delete their own post comments"
  on public.post_comments for delete to authenticated
  using (author_id = (select auth.uid()));

create policy "Authenticated users can read their post views"
  on public.post_views for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Post views follow post visibility"
  on public.post_views as restrictive for select to authenticated
  using (exists (select 1 from public.posts where posts.id = post_views.post_id));
create policy "Users can record views of visible posts"
  on public.post_views for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.posts where posts.id = post_views.post_id)
  );

create policy "Authenticated users can read their post shares"
  on public.post_shares for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Post shares follow post visibility"
  on public.post_shares as restrictive for select to authenticated
  using (exists (select 1 from public.posts where posts.id = post_shares.post_id));
create policy "Users can share visible posts"
  on public.post_shares for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.posts where posts.id = post_shares.post_id)
  );

create policy "Authenticated users can read social profiles"
  on public.social_profiles for select to authenticated
  using (true);
create policy "Users can manage their own social profile"
  on public.social_profiles for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Authenticated users can read follows"
  on public.user_follows for select to authenticated
  using (follower_id = (select auth.uid()) or followed_id = (select auth.uid()));
create policy "Users can follow as themselves"
  on public.user_follows for insert to authenticated
  with check (follower_id = (select auth.uid()) and followed_id <> (select auth.uid()));
create policy "Users can unfollow as themselves"
  on public.user_follows for delete to authenticated
  using (follower_id = (select auth.uid()));

create policy "Users can report visible posts as themselves"
  on public.post_reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and exists (select 1 from public.posts where posts.id = post_reports.post_id)
  );

create policy "Users can read blocks involving themselves"
  on public.post_blocks for select to authenticated
  using (blocker_id = (select auth.uid()) or blocked_id = (select auth.uid()));
create policy "Users can block others as themselves"
  on public.post_blocks for insert to authenticated
  with check (blocker_id = (select auth.uid()) and blocked_id <> (select auth.uid()));
create policy "Users can remove their own blocks"
  on public.post_blocks for delete to authenticated
  using (blocker_id = (select auth.uid()));

create policy "Users can read their own reel preferences"
  on public.reel_prefs for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Users can create their own reel preferences"
  on public.reel_prefs for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Users can update their own reel preferences"
  on public.reel_prefs for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "Users can delete their own reel preferences"
  on public.reel_prefs for delete to authenticated
  using (user_id = (select auth.uid()));
