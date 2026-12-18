-- YFG editorial workflow foundation. Existing legacy queue rows are not migrated
-- implicitly; they retain their original state and require human reconciliation.

create table if not exists public.yfg_editorial_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('reader', 'editor', 'approver', 'admin')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.yfg_content_packages (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  pillar text not null default '',
  series text not null default '',
  source_message_id text,
  source_refs jsonb not null default '[]'::jsonb check (jsonb_typeof(source_refs) = 'array'),
  scripture_context jsonb not null default '[]'::jsonb check (jsonb_typeof(scripture_context) = 'array'),
  audience_need text not null default '',
  format text not null default '',
  format_rationale text not null default '',
  evidence_summary text not null default '',
  trend_hypothesis jsonb,
  rights jsonb not null default '[]'::jsonb check (jsonb_typeof(rights) = 'array'),
  testimony_consent jsonb,
  creative_version text not null default '1',
  editorial_rules_version text not null default '1.0.0',
  review_signoffs jsonb not null default '{}'::jsonb check (jsonb_typeof(review_signoffs) = 'object'),
  status text not null default 'brief' check (status in ('brief','draft','needs_review','approved','scheduled','published','failed')),
  scheduled_at timestamptz,
  platform_post_id text,
  platform_post_url text,
  platform_confirmation jsonb,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists yfg_content_packages_status_schedule_idx
  on public.yfg_content_packages (status, scheduled_at);

create table if not exists public.yfg_ai_workflow_jobs (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  template text not null check (template in ('research_brief','series_evaluation','video_blueprint','first_script_draft','repurposing_package','performance_report')),
  template_version text not null default '1.0.0',
  idempotency_key text not null check (length(idempotency_key) between 8 and 180),
  input jsonb not null check (jsonb_typeof(input) = 'object'),
  source_refs jsonb not null default '[]'::jsonb check (jsonb_typeof(source_refs) = 'array'),
  output jsonb,
  provider text,
  model text,
  status text not null default 'queued' check (status in ('queued','running','succeeded','failed')),
  attempts integer not null default 0 check (attempts between 0 and 5),
  error_code text,
  error_summary text,
  requested_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (requester_id, idempotency_key)
);

create index if not exists yfg_ai_workflow_jobs_requester_created_idx
  on public.yfg_ai_workflow_jobs (requester_id, requested_at desc);

create table if not exists public.yfg_workflow_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  package_id uuid references public.yfg_content_packages(id) on delete set null,
  ai_job_id uuid references public.yfg_ai_workflow_jobs(id) on delete set null,
  action text not null,
  from_state text,
  to_state text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.yfg_guard_editorial_package_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  required_signoff text;
  signoffs text[] := array['interpretation','sensitive_content_and_consent','exact_quotes_and_rights','final_script','editorial_approval'];
begin
  if tg_op = 'INSERT' and new.status <> 'brief' then
    raise exception 'Editorial packages must begin as a brief';
  end if;

  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    if not (
      (old.status = 'brief' and new.status = 'draft') or
      (old.status = 'draft' and new.status in ('needs_review','brief')) or
      (old.status = 'needs_review' and new.status in ('draft','approved')) or
      (old.status = 'approved' and new.status in ('draft','scheduled')) or
      (old.status = 'scheduled' and new.status in ('approved','published','failed')) or
      (old.status = 'failed' and new.status = 'draft')
    ) then
      raise exception 'Invalid editorial workflow transition: % -> %', old.status, new.status;
    end if;
  end if;

  if new.status in ('needs_review','approved','scheduled','published') then
    if btrim(new.title) = '' or btrim(new.pillar) = '' or coalesce(btrim(new.source_message_id),'') = '' or
       jsonb_array_length(new.source_refs) = 0 or jsonb_array_length(new.scripture_context) = 0 or
       btrim(new.audience_need) = '' or btrim(new.format) = '' or btrim(new.format_rationale) = '' then
      raise exception 'Package is incomplete: title, pillar, source, dated sources, Scripture context, audience need, format, and rationale are required';
    end if;
  end if;

  if new.status in ('approved','scheduled','published') then
    foreach required_signoff in array signoffs loop
      if coalesce(new.review_signoffs -> required_signoff ->> 'approved','false') <> 'true'
         or nullif(new.review_signoffs -> required_signoff ->> 'reviewer_id','') is null
         or nullif(new.review_signoffs -> required_signoff ->> 'reviewed_at','') is null then
        raise exception 'Human sign-off is required for %', required_signoff;
      end if;
    end loop;
    if jsonb_array_length(new.rights) = 0 then
      raise exception 'Rights records are required before approval';
    end if;
  end if;

  if new.status = 'scheduled' and (new.scheduled_at is null or (tg_op = 'UPDATE' and old.status not in ('approved','scheduled'))) then
    raise exception 'Only an approved package with an explicit schedule can be scheduled';
  end if;

  if new.status = 'published' and tg_op = 'UPDATE' and new.status is distinct from old.status and old.status <> 'scheduled' then
    raise exception 'Only a scheduled package can be reconciled as published';
  end if;
  if new.status = 'published' and (nullif(new.platform_post_id,'') is null or nullif(new.platform_post_url,'') is null or new.platform_confirmation is null) then
    raise exception 'Published requires a confirmed platform post ID, URL, and response evidence';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists yfg_guard_editorial_package_transition on public.yfg_content_packages;
create trigger yfg_guard_editorial_package_transition
before insert or update on public.yfg_content_packages
for each row execute function public.yfg_guard_editorial_package_transition();

alter table public.yfg_editorial_members enable row level security;
alter table public.yfg_content_packages enable row level security;
alter table public.yfg_ai_workflow_jobs enable row level security;
alter table public.yfg_workflow_audit_log enable row level security;

revoke all on table public.yfg_editorial_members, public.yfg_content_packages,
  public.yfg_ai_workflow_jobs, public.yfg_workflow_audit_log from anon, authenticated;
grant select, insert, update, delete on table public.yfg_editorial_members,
  public.yfg_content_packages, public.yfg_ai_workflow_jobs, public.yfg_workflow_audit_log to service_role;
grant usage, select on sequence public.yfg_workflow_audit_log_id_seq to service_role;
revoke all on function public.yfg_guard_editorial_package_transition() from public, anon, authenticated;
