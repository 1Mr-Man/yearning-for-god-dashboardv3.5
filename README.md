# Yearning for God — Media Workspace

## Editorial governance

Read [YFG Editorial Operating Rules v1.1.0](docs/YFG-EDITORIAL-OPERATING-RULES-v1.1.0.md) before planning or producing content. The [2026-12-18 platform audit](docs/YFG-PLATFORM-AUDIT-2026-12-18.md) records findings and follow-up changes. [Production security setup](docs/YFG-PRODUCTION-SECURITY-SETUP.md) explains Edge Function secrets, editorial membership, the publishing pause, and the remaining app-wide RLS migration.

[Presenter and storytelling bible](docs/YFG-PRESENTER-AND-STORYTELLING-BIBLE-v1.0.md) defines the digital host and narrative approach.

A Christian media operations dashboard for planning, preparing, reviewing, and coordinating content rooted in a deeper hunger for God. This is an internal workspace, not a public-facing product site or a social network publishing service.

## Requirements

- Node.js 20 or later
- npm
- A Supabase project configured with the tables and Row Level Security policies required by the app

## Local setup

1. Install dependencies:

   ```powershell
   npm install
   ```

2. Create a local environment file from the example:

   ```powershell
   Copy-Item .env.example .env.local
   $envLines = Get-Content .env.local
   if (-not ($envLines -match '^VITE_SUPABASE_URL=')) { Add-Content .env.local 'VITE_SUPABASE_URL=' }
   if (-not ($envLines -match '^VITE_SUPABASE_ANON_KEY=')) { Add-Content .env.local 'VITE_SUPABASE_ANON_KEY=' }
   ```

3. In `.env.local`, set your Supabase project URL and **publishable/anon client key**:

   ```dotenv
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-publishable-or-anon-key
   ```

   These Vite variables are bundled into the browser. Never put a Supabase service-role key, Facebook/Meta access token, or other server secret in a `VITE_` variable or in client code. Configure and verify Supabase Row Level Security before exposing project data.

4. Start the development server:

   ```powershell
   npm run dev
   ```

5. Build and preview the production bundle:

   ```powershell
   npm run build
   npm run preview
   ```

## Current publishing behavior

The queue and calendar help organize content and publication work. A queue status change alone does **not** prove a post was published. Confirm manual publication with a real post URL, and do not enable unattended publishing unless a server-side platform integration verifies the platform response and stores its post ID/URL.

Social-account dry tests in this dashboard are local workflow checks; they do not make a live post or validate a platform API connection. Never paste Facebook or Instagram access tokens into this dashboard or into chat. Store platform credentials only in a protected server-side secret manager.

## Tests

Run the project checks with:

```powershell
npm test
npm run build
```

## Architecture notes

- React app built with Vite.
- `src/utils/supabase.js` is the shared browser-safe Supabase client; configuration comes from local environment variables.
- The Supabase publishable/anon key is public by design; access restrictions belong in Supabase Row Level Security policies.
- Platform publishing, OAuth token handling, refresh, retries, and scheduling should be implemented in a trusted backend (for example, Supabase Edge Functions), never in the browser.
