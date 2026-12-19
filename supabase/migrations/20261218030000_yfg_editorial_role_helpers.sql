-- Safe first stage: install read-only role helpers without changing table access.
create or replace function public.yfg_current_editorial_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.role
  from public.yfg_editorial_members as m
  where m.user_id = auth.uid() and m.active = true
  limit 1;
$$;

create or replace function public.yfg_has_editorial_role(allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.yfg_current_editorial_role() = any(allowed_roles), false);
$$;

revoke all on function public.yfg_current_editorial_role() from public, anon;
revoke all on function public.yfg_has_editorial_role(text[]) from public, anon;
grant execute on function public.yfg_current_editorial_role() to authenticated;
grant execute on function public.yfg_has_editorial_role(text[]) to authenticated;
