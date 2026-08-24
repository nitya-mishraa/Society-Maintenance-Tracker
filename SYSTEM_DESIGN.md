# Society Maintenance Tracker — System Design

## Complaint history model

The current complaint row stores the latest status and priority for fast list and dashboard reads. Every complaint also owns an append-only set of history rows. A history row records the old status, new status, actor, optional note, and timestamp. Creation writes an initial row with no old status. An admin status update validates the allowed forward transition, updates the current complaint, and appends the history row as one logical operation. Resolved complaints cannot be reopened, and old rows are never edited or deleted, preserving an auditable lifecycle.

## Overdue detection

Overdue status is derived rather than permanently stored. The service reads `OVERDUE_THRESHOLD_DAYS` (default three), compares the current time to `created_at`, and only marks Open or In Progress complaints overdue after the threshold. Resolved complaints always return `overdue: false`. The same calculation powers the admin list ordering and dashboard overdue count, so the indicator cannot drift from the aggregate.

## Photo handling

Complaint creation accepts an optional photo. In production, the API validates the MIME type and byte limit, uploads the file to Cloudinary or another object-storage provider, and stores only its returned URL in PostgreSQL. The database never stores image binary data. The client renders the URL only when present and can fall back to the text complaint when no photo was attached. Storage credentials are environment variables and are never included in client bundles.

## Notification flow

The notification service is separate from route handlers. After a valid admin status change commits, it sends the resident an email containing the complaint reference, previous and new statuses, note, and relevant context. When an admin creates an important notice, the service loads resident addresses and sends the notice title, content, and important designation. Normal notices do not trigger email. Missing local email configuration is treated as a logged, non-fatal delivery skip; database updates still succeed and the required setup is documented.