# YFG production workflow setup

## Editorial AI endpoint

`yfg-ai-workflow` is deployed with JWT verification enabled. It supports the six versioned templates and stores inputs, supplied source references, output, provider/model, status, attempts, idempotency key, and audit events. Provider credentials are read only by the Edge Function. Every response is a draft; the endpoint cannot approve, schedule, or publish.

Configure these Edge Function secrets in Supabase before use:

- `YFG_SERVICE_ROLE_KEY`: service-role key, server-side only.
- `OPENAI_API_KEY`: provider key, server-side only.
- `YFG_OPENAI_MODEL`: configured Responses API model name.
- `YFG_APP_ORIGIN`: exact dashboard origin for browser CORS, for example the deployed HTTPS origin.

Supabase provides `SUPABASE_URL` and its publishable/anon key to Edge Functions. If those environment names differ in the project, configure `SUPABASE_ANON_KEY` or `SUPABASE_PUBLISHABLE_KEY` as a server secret. Never put any of these values in a `VITE_` variable.

The `public.yfg_editorial_members` table has RLS enabled and no client policies; only `service_role` can read it. Provision each invited Auth account explicitly from the SQL editor, replacing the email and role:

```sql
insert into public.yfg_editorial_members (user_id, role)
select id, 'admin'
from auth.users
where lower(email) = lower('replace-with-editor@example.org')
on conflict (user_id) do update
set role = excluded.role, active = true, updated_at = now();
```

Allowed roles are `reader`, `editor`, `approver`, and `admin`. Only `editor`, `approver`, or `admin` may run AI workflows. Do not enable public sign-up to provision access. No member is seeded automatically.

## Publishing remains paused

The `auto-publish-due-posts` function now returns `503 PUBLISHING_PAUSED` without writing queue rows. The `auto-publish-due-posts-every-5-minutes` Cron job is inactive. Do not re-enable it until a provider API has been implemented and verified, with approved-item checks, platform-specific validation, rate limits, idempotency, audit logging, post ID/URL reconciliation, and a kill switch. The currently deployed provider function must not be replaced with a status-only update.

## Legacy database exposure requiring an access decision

The connected project has six public tables with RLS disabled: `minister_profiles_main`, `content_queue_main`, `prayer_themes_main`, `prayer_schedule`, `minister_tones`, and `publishing_settings`. Several other YFG tables have RLS enabled but policies that grant `anon` unrestricted read/write access. The Vite app now has an app-wide sign-in gate, and the role-check helper functions are installed in production. Table access policies are still being rolled out in stages; anonymous table access remains a critical open issue until those stages are applied.

The owner account is identified and the app-wide sign-in gate is in the local build. Do not treat the anon key as an access boundary. The existing data includes 170 minister profiles and 234 queue records, so preserve access through a deliberate migration and verify each screen as access policies are applied.

## Approved YFG role model

- **Admin:** the owner; all editing, AI, approval, and access-management permissions.
- **Approver:** can edit and run AI workflows, review and approve content, and manage scheduled/published reconciliation.
- **Editor:** can create and edit briefs/drafts and run AI workflows; cannot approve, schedule, or mark content published.
- **Reader:** read-only; not planned for the initial team.

Planned team: the owner as admin, two approvers, and up to four editors. Approval and admin-only settings are specified in staged database policies; they are not active until the respective migrations are applied. Publishing remains disabled pending provider integration.

The app-wide sign-in gate checks `public.yfg_current_editorial_role()` before mounting the dashboard. The owner account is confirmed in Supabase Auth and has an active `admin` row in `public.yfg_editorial_members`. The role helper functions are installed in production by migration `yfg_editorial_role_helpers`.

```sql
insert into public.yfg_editorial_members (user_id, role)
select id, 'admin'
from auth.users
where lower(email) = lower('YOUR_SUPABASE_LOGIN_EMAIL')
on conflict (user_id) do update
set role = excluded.role, active = true, updated_at = now();
```

Use `approver` or `editor` for teammates. Revoke access by setting `active = false`; do not delete editorial history. Staged policy migrations are prepared locally: `20261218031000_yfg_admin_settings_access.sql` and `20261218032000_yfg_editorial_queue_access.sql`. Neither has been applied. Deploy the sign-in-gated frontend before applying them; an unmodified hosted build cannot use the authenticated policies. The previous all-table migration proposal was removed and not applied.
