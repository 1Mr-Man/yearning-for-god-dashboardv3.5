-- Stage 1: protect settings and connected-account records for admins only.
do $$
declare
  target_table text;
  existing_policy record;
  sequence_name text;
begin
  foreach target_table in array array['publishing_settings','social_account_settings','platform_accounts_from_dashboard'] loop
    if to_regclass(format('public.%I', target_table)) is null then
      continue;
    end if;
    execute format('alter table public.%I enable row level security', target_table);
    for existing_policy in select policyname from pg_policies where schemaname='public' and tablename=target_table loop
      execute format('drop policy %I on public.%I', existing_policy.policyname, target_table);
    end loop;
    execute format('revoke all on table public.%I from anon, authenticated', target_table);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', target_table);
    execute format('grant all on table public.%I to service_role', target_table);
    execute format('create policy yfg_admin_all on public.%I for all to authenticated using (public.yfg_has_editorial_role(array[''admin''])) with check (public.yfg_has_editorial_role(array[''admin'']))', target_table);
    for sequence_name in
      select s.relname
      from pg_class s
      join pg_depend d on d.objid=s.oid and d.classid='pg_class'::regclass
      join pg_class t on t.oid=d.refobjid
      join pg_namespace n on n.oid=s.relnamespace
      where n.nspname='public' and t.relname=target_table and s.relkind='S'
    loop
      execute format('grant usage, select on sequence public.%I to authenticated', sequence_name);
    end loop;
  end loop;
end $$;
