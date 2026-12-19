# Production hosting and installation

The app can be hosted as a static frontend using Netlify. Configure your own Supabase project and authentication redirect URLs.

The included Netlify configuration builds a static HTTPS frontend with Node.js 22, npm run build, and the dist publish directory. Configure your own dedicated Supabase project before enabling cloud mode.

## After approval

1. Create a dedicated Netlify site on the Free plan. Connect a source-only checkout or upload the built dist directory. Exclude browser backups and .env.local from uploads.
2. For hosted builds, set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to the dedicated project's public URL and publishable key. For direct dist uploads, build with the existing local configuration.
3. Add the deployed HTTPS root and the same URL with ?recovery=1 to Authentication URL Configuration in the dedicated Supabase project. Set the production root as Site URL and retain the existing loopback redirects for local development.
4. Sign in on the deployed origin and verify cloud data before installing on another device. Use the same account on each device.
5. If this workspace is only for the owner, confirm that no new accounts are needed before disabling signups in Supabase. Row-level security controls access to existing workspace records.

Vercel Hobby is restricted to noncommercial personal use. Netlify is the prepared alternative.

## Install

- Chrome or Edge on desktop and Chrome on Android: open the HTTPS app and select Install from the address bar or browser menu.
- Safari on iPhone or iPad: open the HTTPS app, use Share, then Add to Home Screen.
- To preview production PWA behavior locally, run npm run build followed by npm run preview. The development server does not register the production worker.

The service worker caches only a static offline notice. Sign-in, viewing cloud data, edits, and synchronization require an active internet connection.

## Vendor Management release

Export a fresh private JSON workspace backup from Settings before applying the attachment migration to the existing Fijas Workspace Supabase project. Keep the backup private. After applying `supabase/migrations/202612070002_vendor_attachments.sql`, verify the bucket is private and only the owner can upload, read, or remove their files. Use synthetic invoices for the storage smoke test. The migration does not rewrite workspace rows.

Vendor invoices and their payments are tracked in the Vendors tab. Use either a vendor invoice or a standalone Expense for the same bill. A vendor payment settles its invoice balance without adding another Finance transaction. Vendor reports apply invoice discounts proportionally to line items and allocate payments against remaining line balances. The workspace JSON backup records file references. Replacing or removing an attachment updates that reference and retains the previous private object so an older backup can still resolve it.

