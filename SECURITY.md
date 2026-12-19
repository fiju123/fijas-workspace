# Security

## Reporting a vulnerability

Use the repository's Security tab to report a vulnerability privately if the private reporting option is available. Avoid including credentials, real client information, invoice files or financial records in public issues.

Provide the affected version, reproducible steps using fictional data and the expected security boundary.

## Deployment guidance

Use a dedicated Supabase project with the supplied owner-scoped database and storage policies. Configure only the browser publishable key in the frontend. Store server credentials and backups privately.

The public demo runs with fictional data in browser storage and has no configured cloud backend.
