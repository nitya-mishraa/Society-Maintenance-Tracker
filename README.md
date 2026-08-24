# Society Maintenance Tracker

HomeHub is a role-based apartment society desk. Residents can raise maintenance complaints and follow a permanent status trail; admins can prioritize, resolve, filter, and report on requests, and publish notices.

## Features

- Resident and admin sign-in with protected role-aware views
- Complaint creation with category, description, optional image URL, priority, status, and overdue flag
- Immutable Open → In Progress → Resolved history with actor, note, and timestamp
- Admin filtering, priority/status updates, dashboard counts, and overdue surfacing
- Important notice pinning and admin notice composer
- Responsive React interface and typed REST client

## Stack and architecture

The workspace uses a pnpm monorepo with a React/Vite frontend in `artifacts/society-maintenance-tracker`, an Express REST service in `artifacts/api-server`, generated OpenAPI clients in `lib/api-client-react`, and PostgreSQL/Drizzle support in `lib/db`. The API contract lives in `lib/api-spec/openapi.yaml`.

## Local development

```bash
pnpm install
pnpm --filter @workspace/api-spec run codegen
pnpm --filter @workspace/api-server run dev
pnpm --filter @workspace/society-maintenance-tracker run dev
```

The managed preview runs the web app at `/` and the API at `/api`. Run `pnpm run typecheck` for the full workspace check.

## Environment variables

Copy `.env.example` to your local environment and set values appropriate for the deployment:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `SESSION_SECRET` | Secret used for signing authentication sessions |
| `OVERDUE_THRESHOLD_DAYS` | Days before an unresolved complaint is overdue; defaults to `3` |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary account name for photo storage |
| `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Cloudinary upload credentials |
| `RESEND_API_KEY` / `RESEND_FROM_EMAIL` | Optional resident notification email configuration |

Local development continues without Cloudinary or Resend; the API returns clear setup errors rather than requiring fake services. Never commit real credentials.

## API overview

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET/POST /api/complaints`
- `GET/PATCH /api/complaints/:id`
- `GET/POST /api/notices`
- `GET /api/admin/stats`

Send the returned bearer token as `Authorization: Bearer <token>`. Residents only see their own complaints; admin routes reject resident tokens.

## Database model

The relational model has `users`, `complaints`, `complaint_history`, and `notices`. Complaints reference their resident, history references both complaint and actor, and notices reference their creator. History rows are append-only. Apply the Drizzle schema with the workspace database workflow before connecting a production database.

## Photo and email setup

Photos should be uploaded to Cloudinary (or an equivalent object store) after validating MIME type and size. PostgreSQL stores only the resulting URL. Status-change emails include the complaint ID, old/new status, note, and complaint context. Important notices are broadcast to resident email addresses; normal notices do not send email.

## Deployment

Publish the web artifact and API service together so `/api` continues to route to the API server. Configure the environment variables in the deployment environment, run the database schema step, and verify the resident and admin workflows in the published preview.

## Demo accounts

The local preview includes seeded demo accounts:

- Resident: `maya@society.local` / `resident123`
- Admin: `admin@society.local` / `admin12345`
