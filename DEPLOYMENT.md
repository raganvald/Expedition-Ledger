# Deploying Expedition Ledger & Building an Android APK

## 1. Environment Variables

Create a `.env` file (or configure these in your hosting dashboard):

```env
APP_URL=https://your-app-domain.com
DATA_ENCRYPTION_KEY=<output of: openssl rand -hex 32>
SESSION_SECRET=<output of: openssl rand -hex 32>
DB_PATH=/data/expedition.db

# Optional: Google Sign-In (redirect URI: <APP_URL>/auth/callback)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# Optional: Removes the browser address bar inside a Trusted Web Activity APK
ANDROID_PACKAGE_NAME=
ANDROID_SHA256_CERT_FINGERPRINTS=
```

> Keep `DATA_ENCRYPTION_KEY` safe and backed up—user emails and names are encrypted with it. Keep `SESSION_SECRET` set so logins survive container restarts.

---

## 2. Server Deployment Options (Best → Self-Hosted)

### Option A (Recommended for Family Beta): Railway or Fly.io
Both build straight from the included `Dockerfile`, give you automatic HTTPS (required for PWA install, push notifications, and Google Sign-In), and support a persistent volume for SQLite:

1. Push this repo to GitHub.
2. Create a new project from the repo on **Railway** (or **Fly.io** / **Render**).
3. Attach a **Persistent Volume** mounted at **`/data`**.
4. Set the environment variables above (`DB_PATH=/data/expedition.db`).
5. Copy the generated `https://...` URL into `APP_URL`, and add `<APP_URL>/auth/callback` to Google Cloud OAuth redirect URIs if using Google Sign-In.

*Tip:* Keep the service scaled to **1 instance** while using SQLite.

### Option B: Self-Hosted with Docker Compose
Run on your own VPS, home server, NAS, or Raspberry Pi:

```bash
cp .env.example .env
# Edit .env with your generated DATA_ENCRYPTION_KEY, SESSION_SECRET, and APP_URL
docker compose up -d --build
```

The server listens on port `3000`, persists the database in the `expedition_data` Docker volume (`/data`), and checks `/api/health`. For HTTPS on a home server, put **Cloudflare Tunnel**, **Tailscale Funnel**, or **Caddy** in front of `http://localhost:3000`.

### Option C: AWS ECS Fargate
Use the included `Dockerfile` and `ecs-task-definition.json` with an **EFS volume** mounted at `/data` and secrets stored in AWS Secrets Manager.

---

## 3. Installing on Android (Fastest vs. `.apk`)

### Fastest Way (No APK Needed)
Open your live `https://...` server URL in **Chrome on Android**, wait a second, and tap **Install App** (or Chrome menu `⋮` → **Install app** / **Add to Home screen**). It installs as a standalone app with its own icon and offline caching.

### Packaging as an Installable Android `.apk` (PWABuilder — No Android Studio)
Once your server is live on an `https://` URL:

1. Go to [pwabuilder.com](https://www.pwabuilder.com/) and paste your live `https://...` URL.
2. Confirm the manifest, icons, and service worker pass, then click **Package for stores** → **Android** → **Download Package** (gives you a signed `.apk` / `.aab` and a `signing-key-info.txt` file).
3. *(Optional, for true full-screen with no Chrome URL bar):* Copy the **Package Name** and **SHA-256 fingerprint** from the downloaded package into `ANDROID_PACKAGE_NAME` and `ANDROID_SHA256_CERT_FINGERPRINTS` on your server and restart. The server automatically serves `/.well-known/assetlinks.json`.
4. Send the `.apk` to your family's Android devices and tap it to install (allow "Install unknown apps" when prompted).

### Alternative: Bubblewrap CLI (Local Build)
```bash
npm install -g @bubblewrap/cli
bubblewrap init --manifest https://your-app-domain.com/manifest.webmanifest
bubblewrap build
```
This outputs `app-release-signed.apk` and prints the SHA-256 fingerprint to put in `ANDROID_SHA256_CERT_FINGERPRINTS`.
