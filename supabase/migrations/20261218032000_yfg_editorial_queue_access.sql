-- Stage 2: member access for the core queue and editorial planning tables.
-- Apply only after the authenticated frontend is deployed and the owner is provisioned.
do $$
declare
  target_table text;
  existing_policy record;
  sequence_name text;
begin
  foreach target_table in array array['content_queue_main','minister_profiles_main','prayer_themes_main','prayer_schedule','minister_tones'] loop
    execute format('alter table public.%I enable row level security', target_table);
    for existing_policy in select policyname from pg_policies where schemaname='public' and tablename=target_table loop
      execute format('drop policy %I on public.%I', existing_policy.policyname, target_table);
    end loop;
    execute format('revoke all on table public.%I from anon, authenticated', target_table);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', target_table);
    execute format('grant all on table public.%I to service_role', target_table);
    execute format('create policy yfg_member_read on public.%I for select to authenticated using (public.yfg_has_editorial_role(array[''reader'',''editor'',''approver'',''admin'']))', target_table);
    execute format('create policy yfg_editor_insert on public.%I for insert to authenticated with check (public.yfg_has_editorial_role(array[''editor'',''approver'',''admin'']))', target_table);
    execute format('create policy yfg_editor_update on public.%I for update to authenticated using (public.yfg_has_editorial_role(array[''editor'',''approver'',''admin''])) with check (public.yfg_has_editorial_role(array[''editor'',''approver'',''admin'']))', target_table);
    execute format('create policy yfg_editor_delete on public.%I for delete to authenticated using (public.yfg_has_editorial_role(array[''editor'',''approver'',''admin'']))', target_table);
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

create or replace function public.yfg_guard_queue_approval_role()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare package_ready boolean := false;
begin
  if tg_op = 'INSERT' then
    if new.status in ('approved','scheduled','published','failed')
       or coalesce(new.approved_for_publishing, false)
       or new.scheduled_at is not null
       or new.external_post_id is not null
       or new.external_post_url is not null then
      raise exception 'New queue items must begin as briefs or drafts; approval and scheduling happen after review';
    end if;
    return new;
  end if;

  if (new.approved_for_publishing is distinct from old.approved_for_publishing)
     or (new.scheduled_at is distinct from old.scheduled_at)
     or (new.status is distinct from old.status and new.status in ('approved','scheduled','published','failed'))
     or (new.external_post_id is distinct from old.external_post_id)
     or (new.external_post_url is distinct from old.external_post_url) then
    if not public.yfg_has_editorial_role(array['approver','admin']) then
      raise exception 'Only an approver or admin may approve, schedule, or reconcile publishing';
    end if;
  end if;

  if new.approved_for_publishing is true and new.approved_for_publishing is distinct from old.approved_for_publishing then
    select exists (
      select 1 from public.yfg_publishing_packages p
      join public.yfg_content_production d on d.id = p.production_id
      where p.id = new.yfg_package_id and p.human_reviewed = true
        and p.status in ('ready','queued') and d.status in ('approved','queued','completed')
    ) into package_ready;
    if not package_ready then
      raise exception 'Approval requires a linked human-reviewed package and approved production record';
    end if;
  end if;

  if new.status = 'scheduled' and new.status is distinct from old.status then
    select exists (
      select 1 from public.yfg_publishing_packages p
      join public.yfg_content_production d on d.id = p.production_id
      where p.id = new.yfg_package_id and p.human_reviewed = true
        and p.status in ('ready','queued') and d.status in ('approved','queued','completed')
        and new.approved_for_publishing is true and new.scheduled_at is not null
    ) into package_ready;
    if not package_ready then
      raise exception 'Scheduling requires an approved queue item with a human-reviewed package and ready production record';
    end if;
  end if;

  if new.status = 'published' and new.status is distinct from old.status
     and (nullif(btrim(new.external_post_id),'') is null or nullif(btrim(new.external_post_url),'') is null) then
    raise exception 'Published status requires a confirmed platform post ID and URL';
  end if;
  return new;
end $$;

drop trigger if exists yfg_guard_queue_approval_role on public.content_queue_main;
create trigger yfg_guard_queue_approval_role before insert or update on public.content_queue_main
for each row execute function public.yfg_guard_queue_approval_role();
revoke all on function public.yfg_guard_queue_approval_role() from public, anon, authenticated;
