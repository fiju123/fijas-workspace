# Contributing to Fijas Workspace

Fijas Workspace welcomes bug reports, feature suggestions, documentation improvements and code contributions from freelancers and developers.

## Get started

1. Fork the repository and clone your fork.
2. Install Node.js 22.12 or newer and run `npm ci`.
3. Run `npm run dev` and explore the fictional sample workspace.
4. Create a branch for one focused change.
5. Run `npm test` and `npm run build` before opening a pull request.

## Report a bug or suggest a feature

Open an issue describing the workflow, steps to reproduce, expected behavior and actual behavior. Include your browser and application version when relevant. Feature suggestions should describe the problem faced by freelancers and the outcome they need.

Screenshots and examples should use fictional sample records. Keep real client details, financial records, vendor bank details, credentials, attachments and exported workspace backups private.

## Code and pull requests

- Follow the existing React and TypeScript component patterns.
- Preserve current data formats, finance calculations, currency separation and owner-scoped cloud access.
- Include a regression test for changes to calculations, synchronization, privacy or data migration.
- Check desktop and mobile layouts for interface changes.
- Explain the change and how it was tested in the pull request.

Cloud testing requires your own Supabase project. Use the documented migrations and a publishable browser key. The public demo build must remain independent of cloud credentials.

Contributions are licensed under the repository's MIT License.
