# TPTrack: Employee & Field Workforce Manager

An installable web app (PWA) for a small land-surveying business. It tracks field workers, their daily
work and agreed pay, payments made, what is still owed, and reports, for one owner/administrator.

This is the **front-end build**. A mock API in `src/api` stands in for the backend and stores data in the
browser's localStorage, so every form, filter, calculation and report works with real persisted records.

## Running it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # business-rule unit tests (Node test runner)
npm run build      # production build + service worker (dist/)
npm run preview    # serve the production build; installable as an app
```

Demo accounts (buttons on the sign-in screen fill them in):

| Role          | Email                | Password     |
| ------------- | -------------------- | ------------ |
| Administrator | `admin@tptrack.app`  | `Survey2026` |
| Read-only     | `viewer@tptrack.app` | `Viewer2026` |

New sign-ups are read-only until an administrator promotes them (Settings › Users & access).

## Stack

React 19 · Vite · MUI 9 (CSS-variables theme with light/dark `colorSchemes`) · SCSS (plain `*.scss`, no
CSS Modules) · Motion (animation) · Geist / Geist Mono (self-hosted fonts) · React Router · dayjs · jsPDF
(lazy-loaded for PDF export) · vite-plugin-pwa.

## Project layout

```
src/
  domain/          Pure business rules shared by UI and API: money, dates, attendance,
                   finance (FIFO allocation, balances), validation, permissions. Unit-tested.
  api/             Mock backend
    db.js          localStorage "database" with atomic transactions + cross-tab sync
    server.js      latency, session check, authorisation, audit, idempotency helpers
    services/      one module per area: auth, employees, projects, workRecords,
                   payments, dashboard, reports, audit, settings
    seed/          demonstration data (every record flagged isSeed: true)
  context/         Auth, settings/formatting, notifications, confirm dialogs, quick actions
  hooks/           useApi (auto-refresh on any data change), useForm, lookups, period
  components/      layout (shell, sidebar, phone tab bar) and reusable UI (DataTable, BottomSheet,
                   SummaryStrip, SelectionBar, PersonAvatar, CountUp…)
  features/        dashboard, work, employees, projects, payments, reports, audit, settings, auth
  styles/          tokens/mixins (auto-injected) and global styles
  theme/           MUI theme: palette, typography, component defaults
```

### Moving to a real backend

Pages only call the functions exported from `src/api/index.js`. Re-implement those with `fetch()` against
the server and the UI stays the same. The `domain/` rules are written to be reused server-side, which is
where they must be enforced. The mock API already rejects invalid writes even when the UI is bypassed.

## Business rules implemented

- **Attendance:** only *approved* records count. Several records for one employee on one date are one
  workday. Period attendance counts distinct dates.
- **Earnings vs payments:** earnings come from approved work, dated by work date. Payments are dated by
  payment date. A period's payments are never subtracted from that period's earnings.
- **Outstanding** = approved earnings − active payment allocations. It is all-time and never negative:
  a payment cannot exceed what is owed.
- **FIFO allocation:** a payment settles the oldest unpaid work first. Allocations can be reviewed and
  re-assigned manually from the payment's detail view.
- **No silent changes to money:** payments and work records are *voided* with a reason, never deleted.
  Released allocations stay in history. Voiding paid work re-applies the money to other unpaid work, or
  holds it as credit that is applied to the next approved work.
- **Duplicate protection:** each form submission carries an idempotency key, so a double click returns the
  original result. A same-amount payment for the same person and day within 10 minutes needs confirmation.
- **History protection:** employees and projects with records can't be deleted; deactivate or archive
  them instead.
- **Audit log:** an append-only record of creates, edits, approvals, voids, payments, allocations, settings
  changes, sign-ins and data operations, with before/after values.
- **Money** is stored as integer minor units with a currency on every record. The operating currency is a
  setting.

## Design

- **Palette: ink and hi-vis lime.** A near-black ink and cool greys carry the interface. One lime, taken
  from survey vests and staff markings, marks the main action, the active tab and today. No gradients.
  Colours live in `src/theme/theme.js` (`palette.tp.*`) and are mirrored as SCSS shortcuts in
  `src/styles/_abstracts.scss`.
- **Shape rule:** containers 20px, controls 12px, chips, pills and avatars fully round.
- **Dark mode** has its own tuned values (lime becomes the primary colour), not an automatic inversion.
  Chart colours were checked for contrast and colour-blind safety in both modes.
- **Motion** is short and purposeful (the active-tab pill slides, totals count up, sheets spring in) and
  switches off when the device asks for reduced motion.

## On a phone

- A bottom tab bar: **Home**, **Work**, a raised **+** (record work, crew entry, record payment, add
  employee, new project), **Pay** and **More** (people, projects, reports, audit log, settings, sign out).
- Lists become cards grouped by day, with **Show more** instead of page controls. Filters open in a
  bottom sheet. Forms open full screen with the save buttons pinned within thumb reach.
- To approve drafts in bulk, tap **Select N drafts** on Daily work, then **Approve**.

## Data entry shortcuts

- Press **W** anywhere to record work, or **P** to record a payment.
- The record-work dialog pre-fills the employee's last agreed amount. Picking a project fills the site and
  client. **Save & add another** keeps the shared details.
- **Crew entry** (`/work/crew`) records a whole crew for one assignment, each person with their own amount.
- The dashboard's *Today on site* card shows the whole crew. Tap someone not yet recorded to record their
  work; tap **Pay** next to anyone in *Owed to crew* to pay them.

## Data, backup and demo data

Settings › Data & backup can download a JSON backup, restore one, remove the demonstration records, or
reload them. In this preview, data lives in this browser only, so take backups.
