begin;

drop function public.today_active_friends();
create function public.today_active_friends(p_limit integer default 3, p_offset integer default 0)
returns table(friend_id uuid, display_name text, active_total integer, avatar_url text)
language sql stable security definer set search_path = '' as $$
  with active as (
    select f.friend_id, f.display_name, count(*) over ()::integer as active_total
    from public.friend_activity(auth.uid()) f
    where f.studied_today
    order by f.display_name, f.friend_id
    limit greatest(1, least(coalesce(p_limit, 3), 100))
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select a.friend_id, a.display_name, a.active_total, photo.url
  from active a
  left join lateral (
    select candidate.url
    from auth.identities i
    cross join lateral (values
      (i.identity_data->>'avatar_url', 1),
      (i.identity_data->>'picture', 2)
    ) candidate(url, priority)
    where i.user_id = a.friend_id and i.provider = 'google'
      and candidate.url ~ '^https://lh[0-9]+[.]googleusercontent[.]com/'
    order by i.last_sign_in_at desc nulls last, candidate.priority, i.id
    limit 1
  ) photo on true
  order by a.display_name, a.friend_id;
$$;

revoke execute on function public.today_active_friends(integer,integer) from public, anon;
grant execute on function public.today_active_friends(integer,integer) to authenticated;

commit;
