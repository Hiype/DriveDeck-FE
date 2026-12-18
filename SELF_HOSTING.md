# Self-Hosting DriveDeck

DriveDeck ships with three Docker Compose environments (`local`, `dev`, and `prod`), each paired with its own environment file (`.env.local`, `.env.dev`, and `.env.prod`).

## Prerequisites

- Docker Engine 24+ and Docker Compose v2 (`docker compose`)
- A **Gemini API key** (`GEMINI_API_KEY`) for AI listing extraction & screenshot analysis
- **Firebase project credentials** — either via `firebase-applet-config.json` (already included) or your own project via `FIREBASE_*` / `VITE_FIREBASE_*` overrides in your `.env.*` file

> **Passkeys & PWA Note:** Browsers require a secure origin (`http://localhost` or `https://your-domain`) for WebAuthn passkeys and Service Workers. When deploying on a remote server, terminate TLS with the included Caddy profile or your own reverse proxy.

---

## 1. Local Development (`docker-compose.local.yml` + `.env.local`)

Mounts the project directory into the container with live reload / Vite HMR enabled:

```bash
# Edit .env.local and add your GEMINI_API_KEY
docker compose --env-file .env.local -f docker-compose.local.yml up --build
```

- App URL: `http://localhost:3000`
- Stop: `docker compose -f docker-compose.local.yml down`

---

## 2. Dev / Staging (`docker-compose.dev.yml` + `.env.dev`)

Builds a self-contained dev container without source bind-mounts (`DISABLE_HMR=true`):

```bash
# Edit .env.dev with your staging GEMINI_API_KEY and optional Firebase/WebAuthn overrides
docker compose --env-file .env.dev -f docker-compose.dev.yml up -d --build
```

- Logs: `docker compose -f docker-compose.dev.yml logs -f`
- Stop: `docker compose -f docker-compose.dev.yml down`

---

## 3. Production (`docker-compose.prod.yml` + `.env.prod`)

Builds the optimized Vite production bundle into an isolated non-root Node 22 image (`node server.ts`):

```bash
# 1. Configure .env.prod (GEMINI_API_KEY, APP_URL, DRIVEDECK_DOMAIN, WEBAUTHN_*, optional VITE_FIREBASE_*)
# 2. Build & start behind your own reverse proxy:
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build

# Or include automatic HTTPS via the bundled Caddy reverse proxy (ports 80 & 443):
docker compose --env-file .env.prod -f docker-compose.prod.yml --profile tls up -d --build
```

Important production notes:
- Pass `--env-file .env.prod` so `VITE_FIREBASE_*` build arguments are embedded into the frontend bundle at image build time.
- Remember to add your custom domain to **Firebase Authentication -> Settings -> Authorized domains** if using Google/Facebook/Email sign-in.
- Verify service health via `GET /api/health`.
