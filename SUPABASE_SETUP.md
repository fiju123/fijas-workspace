# Dedicated Supabase setup

The workspace stays in browser mode until both Supabase values are configured. Cloud mode uses Supabase for workspace records and preserves the original browser copy for explicit migration. Supabase Auth manages its own session in the browser. Never reuse the URL, password, database, or keys of another application.

Create your own dedicated Supabase project. Use your project URL and publishable key in the local environment configuration.

## Set up the project

1. Sign in to the Supabase Dashboard. Open the new-project flow and create a dedicated Free project named **Fijas Workspace**. Select a free organization or create a dedicated free organization if Supabase requires one. Keep the generated database password in your password manager.
2. Confirm that the selected dashboard is **Fijas Workspace**. Open that project's SQL Editor and run the entire file `supabase/migrations/202612060001_workspace.sql` once. It creates 11 owner-scoped tables and the two workspace RPC functions in one transaction.
3. In Authentication settings, keep the email provider enabled and require email confirmation for new accounts. Set the password minimum to at least 12 characters. In Authentication URL Configuration, set the Site URL to `http://127.0.0.1:5174/`. Allow that URL and `http://127.0.0.1:5174/?recovery=1` as redirect URLs. The built-in mailer is limited on hosted projects. If email confirmation or recovery delivery is restricted, configure an email provider you already control before relying on it.
4. Copy `.env.example` to `.env.local` in the Fijas Workspace folder. Fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` using only the new project's URL and publishable key. The publishable key is designed for browser use. Keep database passwords, personal access tokens, secret keys, and service-role keys out of frontend environment variables and chat.
5. Restart with `npm run dev -- --port 5174`. Create an account from the app, confirm the email, and sign in. To restrict signups after the initial account is ready, disable new signups in the dedicated project's Auth settings. Request and open password reset links in the same browser profile for PKCE.
6. Use **Settings → Cloud data migration**. Download the original browser backup first. Review records, select any genuine work edited from older samples, and merge into the signed-in cloud account. Confirm the destination email in the app before merging. Matching stable IDs preserve the cloud record and never create duplicates. Any excluded or conflicting original records remain in the downloadable browser backup. Relationships that refer to excluded demo clients display as unassigned until you select a real client. Importing profile preferences is optional. To migrate from another browser, export its JSON backup first and use **Review a JSON backup**.
7. Verify the migrated client and task counts and a payment record against your backup. Refresh and sign in from another browser profile using the same account to confirm both see the same records. Keep the browser backup until verification is complete.

## Security and synchronization

The signed-in user ID and RLS scope reads and writes to the same owner. Workspace changes are committed transactionally. A revision check rejects concurrent writes based on older snapshots. The client checks for updates when its tab returns to the foreground, when connectivity resumes and every 15 seconds while visible. Cloud changes require an active connection. Records can be exported to JSON or CSV at any time.

The dev server listens on loopback. Other devices need their own way to reach an authorized frontend configured for the same project. A cloud database alone does not make the local URL accessible from a phone.

## Verify before moving real data

Run `npm test` and `npm run build`. The PostgreSQL tests apply the actual migration in an isolated embedded database with synthetic accounts. They check anonymous denial, isolation across every table, transaction rollback, updates, deletes, and concurrent revision checks. Unit tests check sample separation, import deduplication and safe authentication callback handling.

Verify authentication and password recovery using your own project before importing real data. See the Supabase hosted email testing guide for current mail delivery requirements.

