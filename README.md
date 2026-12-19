# Fijas Workspace

A local-first workspace for freelance digital marketing. It brings clients, tasks, content planning, advertising metrics, finances, and notes into a single React and TypeScript application.

**[Try the public demo](https://fiju123.github.io/fijas-workspace/)** · [Installation](#run-locally) · [Contributing](CONTRIBUTING.md) · [MIT License](LICENSE)

[Version 1.0 release](https://github.com/fiju123/fijas-workspace/releases/tag/v1.0.0) · [Demo video (MP4)](https://github.com/fiju123/fijas-workspace/releases/download/v1.0.0/Fijas-Workspace-v1.0-Demo.mp4) · [Changelog](CHANGELOG.md) · [Report a bug or suggest a feature](https://github.com/fiju123/fijas-workspace/issues/new)

The demo opens with fictional sample records and works without registration. Changes stay in the visiting browser. Cloud storage and invoice uploads are available when you configure your own Supabase project.

## Explore the application

| Area | What you can try |
| --- | --- |
| Dashboard and Tasks | Daily priorities, task filters, Kanban, deadlines, recurring tasks and reminders |
| Clients and Content | Client profiles, content approvals and calendar planning |
| Ads Management | Campaign budgets, spend, leads, click metrics and return on ad spend |
| Finance and Services | Transactions, client ledgers, partial payments, service categories and statements |
| Vendors | Multi-profession vendor profiles, line-item invoices, payables, work assignments and internal reports |

The application supports INR, AED and USD, light and dark themes, responsive layouts and PDF, Excel and CSV statements.

## Screenshots

These screenshots show the public demo with fictional client and vendor records.

### Dashboard

![Dashboard with productivity chart, task totals and financial snapshot](docs/screenshots/dashboard.jpg)

### Task management

![Task list with priorities, deadlines and status filters](docs/screenshots/tasks.jpg)

### Finance overview

![Finance dashboard with billing, expenses and client statement controls](docs/screenshots/finance.jpg)

### Vendor management

![Vendor profile and example vendor invoice](docs/screenshots/vendors.jpg)

## Run locally

Use Node.js 22.12 or later and npm.

```sh
npm ci
npm run dev -- --port 5174
```

Open [http://127.0.0.1:5174](http://127.0.0.1:5174). If that port is already in use, Vite prints the URL it selected.

```sh
npm run build
npm test
npm run preview
```

The build runs TypeScript checks and generates a static bundle in `dist/`. The test command covers scheduling, legacy backups, sample cleanup, payment dates, and CSV exports. The preview command serves the production bundle locally. The project uses the WebAssembly build of Rollup on systems that block native add-ons.

To build the isolated GitHub Pages demo, use `npm run build:demo`. The demo build requires empty Supabase environment settings and produces `dist-demo/`. It uses a separate browser storage key for sample data.

## Use the workspace

- **Dashboard** shows open tasks due today, tasks in the Pending status, completed tasks, overdue tasks, and current-month income received. Its productivity chart counts tasks by completion date.
- **Tasks** supports search and filters, inline status updates, and a Kanban board with drag-and-drop and status selectors.
- **Clients** stores contact details, logo URLs, service descriptions, and monthly packages. Open a client's task list from its card.
- **Content Calendar** supports monthly and weekly schedules. Approval and publishing statuses track your workflow.
- **Ads Management** calculates CTR from clicks and impressions, CPC from spend and clicks, CPL from spend and leads, and ROAS from attributed revenue and spend. A metric with a zero denominator is shown as a dash.
- **Finance** tracks income, expenses, and payment status. Monthly totals use the transaction dates you enter. Currency settings change how amounts are displayed.
- **Notes and Settings** organize meeting notes and content ideas, manage your profile and theme, and export or restore a versioned JSON backup.

In browser mode, the first session opens with clearly labeled sample records. Use **Settings → Remove sample data** to remove the original demo records while retaining records you created. Browser-mode data belongs to the current browser profile and origin. Use the same local URL across sessions. Export a backup before clearing browser storage, switching origins or profiles, or replacing records through import.

## Project structure

- `src/components/` contains shared tables, dialogs, controls, and record forms.
- `src/modules/` contains dashboard, task, client, content, ads, finance, notes, and settings screens.
- `src/data/model.ts` defines domain types and shared formatting.
- `src/data/repository.ts` defines the asynchronous `WorkspaceRepository` contract, the local-storage adapter, and backup validation.
- `src/data/seed.ts` supplies the sample workspace.

`src/data/supabase.ts` implements the cloud repository. Browser mode works without an account. With Supabase configured, the app uses email authentication and cloud storage. Content publishing and ad performance tracking use manually entered records.



## Task scheduling and client records

Use the date filters in Tasks for today, tomorrow, upcoming, overdue, or completed work. Upcoming includes all open work after today. Completing a recurring task creates its next scheduled occurrence once, based on the deadline. Monthly tasks keep their original day of the month where possible and use the last day in shorter months. The next occurrence resets checklist and subtask progress and shifts the reminder with the deadline.

Task reminders appear in the workspace bell when due and remain available until dismissed or until the task is completed. The app checks them while it is open. Click a client name to open its profile, including separate views for tasks, the calendar, campaigns, payment history and notes. Finance groups paid transactions by paid date and pending transactions by due date when available.

New workspaces default to INR. AED and USD are available in Settings, and existing workspaces retain their saved currency. Use **Ctrl+K** or **Command+K** to search tasks, clients, and notes from anywhere in the workspace.

Settings exports CSV by record type and full JSON backups. JSON restore replaces the active workspace after confirmation. Cloud migration can merge browser-era backups while separating sample records. Local sample cleanup preserves newly created records, edited demo records, and client profiles referenced by retained records. Legacy records with uncertain sample provenance are kept.

## Supabase cloud mode

See [Dedicated Supabase setup](SUPABASE_SETUP.md) for project configuration, account setup, browser-data migration and hosted verification.

See [Production hosting and installation](DEPLOYMENT.md) for the approval-gated hosting checklist and PWA instructions.

## Finance and client statements

Open Finance and select an individual client, or use the Payments tab on their profile. Use Opening balance or Opening credit only for balances that predate the recorded ledger. Existing paid income entries are represented as a charge and a matching receipt. Existing pending income entries remain charges. New invoices post independently from receipts. Use Pending for unconfirmed cash movements and Paid when the money moves.

One monthly retainer per client and billing month is permitted. Enter the same invoice number on a receipt or discount to prioritize that invoice. When there is no match, credit applies to the oldest open balance first. Unapplied credit carries forward as an advance. Upcoming and overdue amounts cover dated unpaid charges. Date presets include the current month for rolling three- and six-month views. Statements carry forward transactions before the start date and close through the end date.

Amounts are kept separately by currency. Legacy records initially use the workspace currency and keep that denomination if the workspace currency is changed. Client PDF, Excel, CSV and print statements omit internal expense and notes fields. All-client statements include each client and currency separately. The existing Supabase owner policies and transaction payloads require no schema change for this upgrade.

## Finance service categories

Use Finance → Services to maintain active and archived categories. Names are unique even among archived categories. The catalog belongs to your account and synchronizes through the existing workspace settings record. Archive a category to remove it from new selections and restore it to use it again.

Choose an optional service on a billable transaction or expense. A configured default rate fills in the rate and currency. Adjust the quantity or unit rate to calculate the transaction amount, or clear the unit rate to enter an amount directly. The ledger and statement exports use the service name saved on the transaction. Catalog edits do not rewrite historical transaction names, currencies or amounts.

## Vendor management

Finance → Vendors supports vendor profiles, vendor categories, multi-line invoices, partial payments, outsourced task assignments, internal reports and private invoice attachments. Apply both SQL migrations when enabling cloud mode. See the deployment guide for attachment storage and backup considerations.

## Privacy

The sample workspace uses fictional records. Configure your own backend. Keep environment files, credentials, production records, invoice attachments, and workspace backups private.
