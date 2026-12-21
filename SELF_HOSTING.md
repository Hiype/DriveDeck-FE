# DriveDeck Self-Hosting Guide (PostgreSQL + Drizzle + Better Auth)

DriveDeck runs as a pure self-hosted **Next.js App Router** application backed by **PostgreSQL 17**, **Drizzle ORM**, **Better Auth** (database sessions, email/password, passwordless passkeys, optional Google/Facebook OAuth), and live Server-Sent Events (`LISTEN/NOTIFY`). Only **Gemini** (`GEMINI_API_KEY`) is used externally for car listing link extraction and screenshot OCR.

No Caddy or Nginx container is bundled—DriveDeck exposes a local/internal port designed to sit behind your existing shared Nginx reverse proxy.

Set `BETTER_AUTH_SECRET` once and keep it unchanged across container rebuilds and redeploys. Rotating it invalidates existing browser sessions. The app validates it at startup; the local and production Compose files also reject it early if it is missing or blank.

---

## 1. Local Development (`docker-compose.local.yml` + `.env.local`)

```bash
cp .env.example .env.local
# Edit .env.local: set GEMINI_API_KEY and BETTER_AUTH_SECRET (generate once with `openssl rand -hex 32`)
docker compose --env-file .env.local -f docker-compose.local.yml up --build
```

- App: `http://localhost:3000`
- PostgreSQL: `localhost:5432`
- When `SMTP_HOST` is omitted in `local`/`dev`, accounts auto-verify on sign-up and reset links are logged to container logs.
- Database migrations in `drizzle/` apply automatically on startup.

---

## 2. Dev / Staging (`docker-compose.dev.yml` + `.env.dev`)

```bash
cp .env.example .env.dev
# Edit .env.dev: set POSTGRES_PASSWORD, BETTER_AUTH_SECRET, BETTER_AUTH_URL, and GEMINI_API_KEY
docker compose --env-file .env.dev -f docker-compose.dev.yml up -d --build
```

- PostgreSQL stays on the internal Docker network (not exposed publicly).
- Healthcheck: `GET /api/health`
- The app validates `BETTER_AUTH_SECRET` at startup; dev Compose does not pre-validate it.

---

## 3. Production (`docker-compose.prod.yml` + `.env.prod`)

```bash
cp .env.example .env.prod
# Required in .env.prod:
#   POSTGRES_PASSWORD=<strong-random-password>
#   BETTER_AUTH_SECRET=<openssl rand -hex 32>
#   BETTER_AUTH_URL=https://drivedeck.yourdomain.com
#   APP_URL=https://drivedeck.yourdomain.com
#   GEMINI_API_KEY=<your-gemini-api-key>
# Optional in .env.prod:
#   APP_BIND_HOST=127.0.0.1
#   PORT=3000
#   SMTP_HOST / SMTP_PORT / SMTP_SECURE / SMTP_USER / SMTP_PASS / SMTP_FROM
#   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET
#   FACEBOOK_CLIENT_ID / FACEBOOK_CLIENT_SECRET
#   AUTH_AUTO_VERIFY_EMAIL=true   # Only if running prod without SMTP

docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build
```

- Compose refuses to start the app if `BETTER_AUTH_SECRET` is missing or blank.
- Pass `--env-file .env.prod` so Docker Compose substitutes `POSTGRES_PASSWORD`, `APP_BIND_HOST`, and `PORT`.
- If your shared Nginx container runs on an external Docker network (for example `proxy_net`), attach the `app` service to that network and proxy to `http://drivedeck-prod:3000`.
- Remember to configure your OAuth redirect URIs when enabling Google or Facebook:
  - Google: `https://drivedeck.yourdomain.com/api/auth/callback/google`
  - Facebook: `https://drivedeck.yourdomain.com/api/auth/callback/facebook`

---

## 4. Shared Nginx Reverse Proxy Snippet

Add a server block for DriveDeck inside your existing Nginx configuration. **Disabling buffering on `/api/groups/.*/stream` is required for live Server-Sent Events sync**, and forwarding `Host` / `X-Forwarded-Proto` is required for passkeys, secure session cookies, and OAuth callbacks.

```nginx
server {
    listen 443 ssl http2;
    server_name drivedeck.yourdomain.com;

    ssl_certificate     /etc/letsencrypt/live/drivedeck.yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/drivedeck.yourdomain.com/privkey.pem;

    client_max_body_size 20M;

    # Live SSE group sync stream (must disable buffering)
    location ~ ^/api/groups/[^/]+/stream$ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 24h;
    }

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

---

## 5. Passkeys & Health Check

- **WebAuthn Passkeys**: Browsers require HTTPS on remote domains (or `http://localhost` locally). Each account can register **1 passkey**, and returning users who enter their email skip the password screen automatically.
- **Health Endpoint**: `GET /api/health` returns JSON confirming PostgreSQL connectivity and which optional features (`geminiConfigured`, `smtpConfigured`, `googleOAuthConfigured`, `facebookOAuthConfigured`) are enabled.
- **Database Backups**:
  ```bash
  docker exec drivedeck-postgres-prod pg_dump -U drivedeck drivedeck > backup.sql
  ```

---

## 6. "All cars" Market Catalog, Collector Container & Polar.sh Billing

DriveDeck includes a separate **`collector`** Docker Compose service that keeps the Latvia car catalog updated every **12 hours** without putting background fetching load on the Next.js web container. It exposes zero public ports and coordinates with the app through PostgreSQL (`scraper_runs` + `LISTEN/NOTIFY`).

- **Programmatic first**: Parses SS.COM HTML tables and structured JSON-LD / HTML metadata across Latvia car sites and dealers (`ss.com`, `auto24.lv`, `mobile24.lv`, `mollerauto.lv`, `inchcape.lv`, `brcauto.eu`, `bravoauto.lv`, `longo.lv`) with **zero AI API calls**.
- **Admin Panel**: Add your email(s) to `ADMIN_EMAILS` (comma-separated). Once signed in, an **Admin** link appears in the navigation bar (and Profile page) to inspect worker health, toggle sources, trigger immediate syncs, view run history, and override user plan tiers.
- **Polar.sh Setup (Plus €5/mo & Ultimate €12/mo)**:
  1. Create two recurring monthly products in Polar.sh: **Plus (€5/month)** and **Ultimate (€12/month)**.
  2. Set `POLAR_ACCESS_TOKEN`, `POLAR_SERVER` (`sandbox` or `production`), `POLAR_PRODUCT_ID_PLUS`, and `POLAR_PRODUCT_ID_ULTIMATE` in your `.env.*` file.
  3. Configure a Polar webhook pointing to: `https://drivedeck.yourdomain.com/api/auth/polar/webhooks`
  4. Enable `subscription.*` events and copy the signing secret into `POLAR_WEBHOOK_SECRET`.

---

## 7. Google Analytics 4 (Optional)

DriveDeck supports **Google Analytics 4** with **Consent Mode v2** defaults set to `denied` until a visitor clicks **Allow analytics** (and users can change their choice anytime on their Profile page).

- Set `GA_MEASUREMENT_ID="G-XXXXXXXXXX"` in your `.env.*` file (works at **runtime** in Docker with no rebuild needed; `NEXT_PUBLIC_GA_MEASUREMENT_ID` is also supported if set at build time).
- Leave it blank to disable analytics completely with zero external script requests.
- Only anonymous view names and high-level events (`page_view`, `car_vote`, `group_created`, `group_joined`, `send_to_group`, `market_filter_applied`, `begin_checkout`, `purchase`) are sent—never emails, names, invite codes, or private car links.


