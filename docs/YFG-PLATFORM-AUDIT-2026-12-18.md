# YFG dashboard audit

**Repository:** `yearning-for-god-dashboardv3.5-main`
**Audit date:** 2026-12-18
**Baseline:** Editorial rules v1.0.0 in [YFG Editorial Operating Rules](YFG-EDITORIAL-OPERATING-RULES-v1.0.md)

## Executive assessment

The repository is a Vite/React client using Supabase's browser client. It has useful production workspaces and some manual-publishing safeguards, but the legacy planning/publishing path still treats throughput as readiness. It is not ready for automated editorial generation or live publishing. The core risks are bulk scheduled synthetic content, only four queue statuses, browser-originated database writes, missing provenance/rights metadata on legacy records, and UI metrics that treat calendar coverage as readiness. No platform OAuth/API publishing integration or server workflow is present in this codebase.

**Production verification uncovered a more urgent issue:** the connected Supabase project had an active five-minute Cron job invoking an Edge Function that marked due queue items `published` without calling a provider. Of the 130 rows that function had marked published, 50 had no external post ID or URL.

## Findings

### P0 — Bulk planners create scheduled content without editorial review

- `src/App.jsx` builds 25 content pieces per sermon and directly inserts them as `scheduled`; the Sunday workflow builds up to 175 scheduled items for seven days. “Generate Remaining Days” fills up to 25 entries on every uncovered day.
- `src/tabs/SermonEngine.jsx` offers “Generate 25 Daily Posts”; the functions in `src/App.jsx` create 25 generic pillar posts and another 25-item pack as scheduled entries.
- `src/tabs/SundayWorkflow.jsx` advertises 175 posts and directs the operator to an Auto Publisher. The daily limit/load balancing makes an unsustainable volume look like a controlled schedule.
- Generated sermon content can introduce broad theological claims and canned prayer/declaration language without passage context, source references, rights review, or human approval.

**Required change:** Replace bulk schedule actions with one reviewed brief per source message and small, human-selected candidate set. Save candidates as `brief` or `draft`; no generated item should be scheduled directly.

### P0 — Queue state cannot represent the editorial lifecycle

- `src/lib/contentWorkflow.js` declares only `draft`, `scheduled`, `published`, `failed`.
- Existing queue UI and `content_queue_main` records use `draft` for a mix of notes, generated copy, and production tasks. A saved plan can therefore appear to be content.
- Publishing status is a column on the legacy queue, rather than a lifecycle with explicit `needs_review` and `approved` gates. Scheduling paths commonly skip approval.
- There is no package-level completeness validator to block missing source, audience, Scripture context, rights, consent, or human attestations.

**Required change:** Add canonical package/workflow storage with `brief → draft → needs_review → approved → scheduled → published`, plus `failed`; enforce allowed transitions and role checks in Postgres/RPC or trusted backend. Keep legacy statuses mapped during migration and make brief labels prominent in UI.

### P0 — Server trust boundary is absent for AI and publishing

- `src/utils/supabase.js` creates a browser-safe anon client, as documented in README. Database access is directly initiated from `src/App.jsx` and several tabs.
- There are no Edge Functions, n8n workflows, provider secrets, AI job records, OAuth integrations, platform post IDs, or reconciler in this repository.
- A scheduled row is not a platform publishing integration. The UI includes toggles and failure/retry actions, while the publishing handlers currently show that live publishing is unconfigured/disabled. Do not treat those controls as operational publishing.

**Required change:** Keep browser secrets absent. Implement server-side AI job orchestration with input/source/output/model/status, retries and idempotency. Add each platform only after approved API/OAuth integration, token protection, validation, rate limits, pause control, duplicate prevention, audit log, post ID/URL reconciliation, and platform-failure handling.

### P1 — Provenance and rights data are not a first-class requirement

- Legacy queue inserts generally store minister, ministry, type, platform, text, status, and scheduled time only.
- Scripture translation/reference/context, source URLs and dates, exact quote text/attribution, license evidence, testimony consent, and music/visual licensing are not consistently stored or gated.
- The current quote/post generation may present sermon notes as quoted material without verifying whether the text is an exact quote or licensed.

**Required change:** Store structured evidence and rights records. Require a human sign-off for biblical interpretation, exact quotation, sensitive stories/consent, final script, rights, and editorial approval. Automated checks indicate missing fields only; never call a score proof of correctness or permission.

### P1 — Trend and performance signals lack evidence controls

- `src/tabs/PostingPlan.jsx` contains heuristic platform scores (including fixed point increments) and recommendations without required dated source evidence.
- Analytics are primarily dashboard summaries; the repository has no scheduled YouTube Studio/platform import joined to source, series, format, and creative version.
- Growth, ministry outcomes, and revenue are not defined as separate evidence domains in the editorial workflow.

**Required change:** Store dated trend sources as hypotheses, import supported metrics server-side, preserve metric provenance/version links, and keep ministry participation distinct from reach/watch time/revenue. Recommendations should describe observed association and uncertainty, not causation.

### P2 — Six workflow templates and review checklists are not executable

- Research, production, repurposing, and analytics screens exist, but the audited repo does not enforce six versioned JSON workflow contracts end-to-end.
- Series evaluation and required research evidence fields are not enforced. Video duration/beat blueprints and repurposing source linkage are not mandatory schemas.
- No tests currently cover transition permissions, duplicate/retry behavior, or external platform failure reconciliation.

**Required change:** Implement the six contracts defined in editorial rules v1.0.0 (research brief, series evaluation, video blueprint, first script, repurposing, performance report) behind server validation; AI returns drafts and cannot approve.

## Positive controls already present

- README warns against putting service-role or platform secrets in `VITE_` variables and calls out RLS.
- `src/App.jsx` has a manual-publishing warning and disables the bulk-live-publish handler pending server integration.
- `canMarkPublished` validates a URL or verified platform response in `src/lib/contentWorkflow.js`; keep this concept but require persisted platform verification/post ID and audit evidence.
- `src/tabs/PublishingWorkspace.jsx` models approved production packages, which can inform the canonical workflow. Avoid bypassing that gate through the legacy queue.

## Recommended implementation sequence

1. Adopt and version editorial rules; add structured schema and transition policy. Migrate existing content to visibly labeled briefs/drafts; remove the 25/175 schedule actions and coverage-as-readiness copy.
2. Deliver research → reviewed/approved script → human publishing. Require provenance, Scripture context, rights, consent, completeness, and named human review.
3. Add server-side AI assistance and the six validated workflow schemas, with source-carrying drafts, retries, idempotency, permission checks, and tests.
4. Add metadata/repurposing linked to exactly one approved source message; then asset/transcoding workflows.
5. Add provider publishing one channel at a time, only after the controls in P0 are verified. Preserve manual approval and a kill switch.
6. Add scheduled metrics imports and evidence-based recommendations after source/series/format/creative-version joins are reliable.

## Audit scope and limits

This is a source-level audit, not a live Supabase schema/RLS review or provider integration certification. The repository has no checked-in migration/configuration establishing the actual production schema, policies, platform credentials, or deploy state. Those must be reviewed in the configured Supabase project before migration or publishing. The audit does not claim the proposed controls have been implemented in production.

## Follow-up changes and production containment (2026-12-18)

- Replaced the production `auto-publish-due-posts` function with a fail-closed 503 response and deactivated its five-minute Cron job. It does not update queue rows.
- Moved the 50 auto-marked rows without any external post reference to `needs_review`, cleared their misleading `published_at` timestamps, and retained `last_auto_published_at` plus an explanatory error note as evidence. The remaining 80 rows had an external ID or URL and were left for manual reconciliation; a stored reference alone is not proof the platform post is live.
- Added and deployed a server-side `yfg-ai-workflow` Edge Function with JWT/member checks, six validated templates, OpenAI Responses API integration, server-only secrets, source-carrying JSON drafts, idempotency, retries, and audit records. The function is not usable until provider secrets and editorial member rows are provisioned.
- Added a private-by-policy database foundation for editorial members, content packages, AI jobs, and audit records, with RLS enabled and no anon/authenticated policies. Added local UI scheduling gates requiring linked human-reviewed and approved production packages.
- Added an editorial AI workflow screen and transition unit tests. The 25/175 bulk generator controls remain removed.
- The legacy public data surface is still open: six tables have RLS disabled and other YFG tables have unrestricted `anon` policies. Do not enable RLS or remove those policies as a blind fix; the app has no global auth gate and would break. A coordinated staff-account and whole-app RLS migration remains required. See [production security setup](YFG-PRODUCTION-SECURITY-SETUP.md).
