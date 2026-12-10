# Nexio Tech

Albanian-first, English-second technology storefront for customers in Kosovo.

## What works

- Responsive Albanian/English storefront with search, category/brand/price/availability filters, sorting, product detail pages and related products.
- Compare up to three products side by side, including the technical specifications currently recorded for each product.
- Clean `/product/:id` and `/category/:id` routes, route-specific metadata, Product structured data, `/sitemap.xml` and `/robots.txt`.
- Browser-persisted cart and wishlist.
- Product catalogue managed through the secured admin workspace at `#/admin`, with pagination, structured specifications, availability, optional confirmed warranty/delivery text and activity history.
- Quote inbox with staff-only internal notes and new/contacted/confirmed/processing/shipped/completed/cancelled workflow states.
- SQLite-backed catalogue, admin sessions, image uploads and quote-request inbox.
- Customer quote requests are validated server-side, store a product/price/quantity snapshot, and can be tracked in the admin workspace.
- Docker image and Compose deployment with persistent database/session and uploaded-image volumes.

## Run locally

```bash
npm install
cp .env.example .env
# Set a random SESSION_SECRET (at least 32 characters).
npm run admin:create
npm run dev:all
```

Vite runs on port 5173; the API runs on port 4174.

## Run with Docker

```bash
cp .env.example .env
# Generate a secret, then set SESSION_SECRET, ADMIN_EMAIL and ADMIN_PASSWORD in .env.
# Example: openssl rand -base64 48
docker compose up -d --build
```

Open `http://localhost:4174`. On first startup, the app creates the admin account when both bootstrap variables are set and no admin exists. Remove ADMIN_EMAIL and ADMIN_PASSWORD from the environment after successful first startup.

Docker Compose defaults `SESSION_COOKIE_SECURE=false` for the local HTTP address above, so the browser can retain the admin session cookie. If you put the container behind an HTTPS reverse proxy (including a correctly configured Cloudflare Tunnel), set `SESSION_COOKIE_SECURE=true` in `.env` and recreate the container. Non-Compose production deployments keep Secure cookies enabled by default unless explicitly overridden.

Persistent named volumes:
- `nexio-data`: SQLite catalogue, admin accounts and sessions.
- `nexio-uploads`: uploaded product images.

```bash
docker compose logs -f
docker compose ps
docker compose down       # keeps data volumes
docker compose down -v    # DELETES database and uploaded images
```

Create a consistent, verified backup while the storefront is running:

```bash
docker exec nexio-tech npm run backup -- /tmp/nexio-backups
docker cp nexio-tech:/tmp/nexio-backups ./nexio-backups
```

Each timestamped backup folder contains:
- `nexio.sqlite`: SQLite online backup, verified with `PRAGMA integrity_check`.
- `uploads.tar.gz`: uploaded product images, with the archive tested before completion.
- `manifest.json`: creation time, file sizes and verification result.

Restore only during a maintenance window. Stop the app, preserve a copy of the current volumes, then restore the database and uploads into their respective named volumes:

```bash
docker compose stop nexio
# Restore the selected backup folder into the database volume.
docker run --rm -v nexio-data:/data -v "$PWD/nexio-backups/nexio-backup-TIMESTAMP":/backup alpine sh -c 'cp /backup/nexio.sqlite /data/nexio.sqlite && rm -f /data/nexio.sqlite-wal /data/nexio.sqlite-shm'
# Restore uploaded images.
docker run --rm -v nexio-uploads:/uploads -v "$PWD/nexio-backups/nexio-backup-TIMESTAMP":/backup alpine sh -c 'find /uploads -mindepth 1 -maxdepth 1 -exec rm -rf {} + && tar xzf /backup/uploads.tar.gz -C /uploads'
docker compose up -d
```

The restore commands replace the current database and uploaded images. Keep the pre-restore copies until the restored storefront and admin catalogue have been checked. Admin sessions are not included; administrators will need to sign in again.

## Commercial workflow boundary

The cart submits a **quote/order enquiry**, not a paid order. It captures customer contact details and a product/quantity/price snapshot, then appears in the admin inbox. No payment is collected and no stock is reserved. Payment processing, customer accounts, transactional email, delivery pricing, tax invoices and supplier-synchronised stock require real provider/business integrations and are not simulated.

Seed products and imagery are illustrative. Verify supplier data, product specifications, prices, availability, business contact details, delivery and return policies before commercial use.

By default, Docker publishes the application only on `127.0.0.1:4174`, so the admin API is not directly exposed to the network and can sit behind a host reverse proxy or Cloudflare Tunnel. Set `NEXIO_BIND_ADDRESS=0.0.0.0` only when you deliberately need direct network access, and restrict that port with your firewall; production still requires HTTPS.

## Admin account

For local development use `npm run admin:create`. In Docker, bootstrap once with `ADMIN_EMAIL` and a unique `ADMIN_PASSWORD` (minimum 14 characters) in `.env`, then remove both values after the first account is created.

## Admin account

For local development, run `npm run admin:create` from the project. The command resolves the database relative to the project root (or the configured `DATA_DIR`), prints the exact database file it changed, and safely updates the password when the email already exists. It can therefore be used both to create the first admin and to recover access to an existing local admin account. Use a unique password of at least 14 characters.

For Docker, bootstrap the first account with `ADMIN_EMAIL` and a unique `ADMIN_PASSWORD` (minimum 14 characters) in the container environment. Remove those bootstrap values after the first account is created; do not put production credentials in source control.

## Database migrations

SQLite schema changes are tracked with `PRAGMA user_version` and applied transactionally at server startup. Existing databases are upgraded in place; the migration regression test verifies that legacy product, admin, and quote-request records are preserved. Back up the `data` volume before deploying schema changes.

Uploaded images no longer referenced by a product are removed when a product is deleted or its image is replaced. Older orphaned upload files are pruned on the next successful upload after a 24-hour grace period; referenced images are never removed.

The session store now uses the main SQLite database. Existing sessions from the previous separate `sessions.sqlite` store are not carried forward, so administrators will need to sign in again once after this upgrade.

## Structure

- `src/main.js` — storefront routes, cart, wishlist and quote submission
- `src/catalog.js` — seed catalogue and categories
- `src/admin.js` — admin workspace and quote-request inbox
- `server/index.js` — API, SQLite persistence, authentication and uploads
- `Dockerfile` / `docker-compose.yml` — container build and persistent runtime
