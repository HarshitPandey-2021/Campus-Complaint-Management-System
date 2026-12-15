# Backend (Simple Guide)

This backend handles:
- user login and registration
- complaints (create, update, status)
- admin actions (view, assign, analytics)
- file uploads (images, PDFs)

If you are new, read in this order.

## 1) Start point
- `index.js` starts the server and connects the database.
- `src/app.js` sets up Express and connects routes.

## 2) Routes (what URL does what)
Routes only define URLs and call controllers. They are simple.
- `src/routes/auth.js` login, register, refresh, change password
- `src/routes/profile.js` profile view, update, stats
- `src/routes/complaints.js` complaints for students and admins
- `src/routes/adminComplaints.js` admin-only complaint actions
- `src/routes/files.js` authorized image/PDF file access
- `src/routes/health.js` health checks

## 3) Controllers (real logic)
Controllers do the work: validation, database queries, response.
- `src/controllers/authController.js` auth logic
- `src/controllers/profileController.js` profile logic
- `src/controllers/complaintsController.js` complaint logic
- `src/controllers/filesController.js` file logic
- `src/controllers/healthController.js` health checks
- `src/controllers/adminLogsController.js` admin logs

## 4) Middleware (helpers used by routes)
- `src/middlewares/auth.js` checks app-scoped session cookies and role
- `src/middlewares/csrf.js` protects cookie-authenticated state changes
- `src/middlewares/upload.js` handles file uploads

## 5) Config (external services)
- `src/config/db.js` connects MongoDB and creates indexes
- `src/config/cloudinary.js` connects Cloudinary

## 6) Utils (small helpers)
- `src/utils/toObjectId.js` convert string to Mongo ObjectId
- `src/utils/normalizeRole.js` normalize role text
- `src/utils/cloudinaryUpload.js` upload file buffer to Cloudinary

---

## Production

- Set `NODE_ENV=production`.
- Use strong, unique values for `JWT_SECRET` and `JWT_REFRESH_SECRET`.
- Run Node.js `20.19.0` or newer.
- Set `CORS_ORIGINS` to the exact comma-separated frontend origins that need API access. For local LAN testing, include the UI origin including its port, for example `http://10.0.0.25:5174`.
- Set `TRUST_PROXY` to the number of trusted reverse proxies in front of the API; use `0` to disable proxy trust. The production default is one; do not increase it unless the network topology requires it.

## Admin provisioning

Public registration always creates student accounts. Provision administrators from a trusted machine with `npm run create-admin`; configure the guarded provisioning variables documented in `.env.example` first. The script requires the explicit provisioning flag and expected database name and refuses to create another admin if one already exists.

## Database startup checks and attachments

Startup normalizes account emails and creates unique indexes for emails and complaint IDs. Duplicate normalized emails, complaint IDs, or password-reset challenges stop startup; resolve those records before restarting rather than allowing ambiguous ownership or identifiers. A legacy non-unique password-reset `userId` index is replaced with the required unique index only after the duplicate check passes. The complaint counter is initialized from existing `CMP<number>` IDs.

Complaint index initialization checks duplicate complaint IDs before creating complaint indexes and reports conflicting values without changing complaint records. The complaint and admin-log indexes are created idempotently; startup reports which required indexes were created or already present. Existing index definitions with conflicting uniqueness or partial-filter options stop startup for manual resolution.

### Resolving duplicate complaint IDs in local development

If startup reports duplicate IDs, keep the API stopped and run the read-only report against the local development database:

```powershell
cd backend
npm run report:duplicate-complaint-ids
```

The report lists each conflicting MongoDB record ID with its submission date, status, attachment counts, and the number of matching admin-log references. It omits complaint text, user details, and Cloudinary metadata. Candidate replacement IDs are suggestions only; the script does not write to MongoDB.

Review the complaint records and choose which one keeps each existing `complaintId`. Admin logs store a complaint ID string and may not identify which duplicate record they refer to, so do not bulk-update those logs; correlate any affected entries manually. After backing up the local database, update only the reviewed complaint by its MongoDB `_id` and its current `complaintId` (compare-and-set), assigning an unused candidate ID. Verify no duplicate string IDs remain, then restart the API so it can create the unique index and initialize the counter. Do not run repair updates against production or shared data without explicit authorization.

The complaint list endpoints (`/api/complaints`, `/api/complaints/mine`, and `/api/complaints/admin/all`) return paginated envelopes with `items`, `page`, `limit`, `timeline`, `images`, and `total`. Page size defaults to 20 and is capped at 50. Filters and sorting are applied in MongoDB before pagination; list items omit descriptions and Cloudinary metadata, and include only compact timeline/image summaries and authorized backend attachment routes.

Browser sessions use app-scoped HttpOnly access and refresh cookies. Production cookies are Secure and SameSite=Lax. State-changing API calls require the app's CSRF header and an allowed Origin. Frontends call their same-origin `/api` route; configure Vite proxies locally and Vercel rewrites for deployed apps. Login handoff uses a short-lived, single-use code sent through origin-checked `postMessage`, not a URL.

New complaint images and PDFs are stored as Cloudinary authenticated assets. The database retains private asset metadata; API responses expose opaque backend attachment paths, and authenticated backend proxy routes check complaint ownership or admin access before delivery. Legacy public URLs are not served directly and will be unavailable until migrated.

Complaint uploads allow up to three images compressed by the portal to 300 KiB each, plus one PDF up to 2 MiB. The backend independently enforces these count and size limits and validates uploaded file signatures before storage.

### Legacy attachment inventory and migration

The migration command is read-only unless explicitly invoked with `--apply`. Run it only against an isolated development, test, or staging database whose `DB_NAME` includes `dev`, `test`, or `staging`:

```powershell
cd backend
npm run migrate:attachments
```

The inventory reports counts for private, public-candidate, and unmapped active image/PDF references, plus archived legacy references requiring manual review. It does not print Cloudinary URLs, public IDs, or credentials. Public-candidate entries are not proof that the original file is valid or correctly mapped; inspect the inventory and isolate test data before applying.

Set `ATTACHMENT_MIGRATION_ENV=isolated-staging`, a dedicated isolated MongoDB URI, the staging Cloudinary cloud name, and a staging/test/dev `DB_NAME` for inventory-only runs. An apply run additionally requires staging Cloudinary credentials, `ALLOW_ATTACHMENT_MIGRATION=1`, and `ATTACHMENT_MIGRATION_DB_NAME` exactly matching `DB_NAME`:

```powershell
$env:ATTACHMENT_MIGRATION_ENV = "isolated-staging"
$env:ATTACHMENT_MIGRATION_MONGODB_URI = "<dedicated isolated staging URI>"
$env:ALLOW_ATTACHMENT_MIGRATION = "1"
$env:ATTACHMENT_MIGRATION_DB_NAME = "ccms-staging"
npm run migrate:attachments -- --apply
```

For an inventory-only run, set `ATTACHMENT_MIGRATION_ENV`, the dedicated `ATTACHMENT_MIGRATION_MONGODB_URI`, `CLOUDINARY_CLOUD_NAME`, and staging `DB_NAME` but omit `--apply`. Do not reuse the application or production database URI.

The script validates HTTPS Cloudinary source URLs, size and file signatures, uploads to authenticated storage, verifies byte-for-byte content through private delivery, then uses a compare-and-set database update. It retains original references in `legacyAttachments`; a race or failed verification leaves the old database reference untouched. It never deletes or revokes the old Cloudinary asset. Review failures and unmapped records manually. Public asset revocation is a separate operation requiring explicit authorization after migration and access-control verification.

No staging inventory or migration has been run as part of this source change. Existing asset totals, successful migrations, and public URL revocation therefore remain externally unverified.

Legacy browser sessions migrate once when an unexpired signed access token is present; old refresh tokens are not accepted. Users whose old access token has expired must sign in again.

## Tests

Run the focused backend security tests with `npm test`.
## Production (Render)

### Required environment variables

| Variable | Example / notes |
|----------|-----------------|
| `BREVO_API_KEY` | `xkeysib-...` from Brevo → API keys |
| `MAIL_FROM` | Verified sender in Brevo (Senders & IP) — **not** the SMTP login |
| `MAIL_FROM_NAME` | `CCMS Team` |
| `SMTP_USER` | Brevo SMTP login e.g. `a440c1001@smtp-brevo.com` |
| `SMTP_PASS` | Brevo **SMTP key** (fallback if API IP blocked) |
| `SMTP_HOST` | `smtp-relay.brevo.com` (default if omitted) |
| `NODE_ENV` | `production` |

### Brevo IP blocking (common Render issue)

If **Security → Authorized IPs → block unauthorized IPs** is ON for API keys, Render will fail with 401/403.

**Permanent fix:** disable IP restriction for API keys, **or** set `SMTP_USER` + `SMTP_PASS` so the backend auto-falls back to Brevo SMTP when the API is blocked.

### Verify after deploy

Open: `https://your-render-url.onrender.com/health/email`

- `"ok": true` → email is configured
- `"ok": false` → check `"issues"` array and fix Render env vars

Without email config, `/auth/forgot-password/request` returns **503**.
- Copy `.env.example` to `.env` and fill in all required variables.
