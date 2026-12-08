create or replace function public.get_my_latest_verification_rejection()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select verification_requests.rejection_reason
  from public.verification_requests
  where verification_requests.user_id = (select auth.uid())
    and verification_requests.status = 'rejected'
  order by verification_requests.reviewed_at desc nulls last,
    verification_requests.created_at desc
  limit 1;
$$;

revoke all on function public.get_my_latest_verification_rejection()
  from public, anon;
grant execute on function public.get_my_latest_verification_rejection()
  to authenticated;
