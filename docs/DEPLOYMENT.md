# Deployment Guide

This guide provides comprehensive instructions for deploying the ComboCard game application.

## Table of Contents

- [Requirements](#requirements)
- [Quick Start](#quick-start)
- [Development Setup](#development-setup)
- [Production Deployment](#production-deployment)
- [Going Live on the Internet](#going-live-on-the-internet)
- [Docker Deployment](#docker-deployment)
- [Testing](#testing)
- [CI/CD Pipeline](#cicd-pipeline)
- [Environment Variables](#environment-variables)
- [Troubleshooting](#troubleshooting)

---

## Requirements

### System Requirements

- **Node.js**: 20.19 or later (LTS recommended)
- **npm**: 8.x or later (bundled with Node.js)
- **Git**: For version control
- **PostgreSQL**: 17 recommended. Required to keep data across restarts, see [DATABASE.md](DATABASE.md)
- **Optional**: Docker and Docker Compose for containerized deployment

### Recommended Tools

- **nvm**: For managing Node.js versions
- **VS Code**: Recommended IDE with ESLint/Prettier extensions

---

## Quick Start

### 1. Clone the Repository

```bash
git clone https://github.com/your-org/combocard-game.git
cd combocard-game
```

### 2. Install All Dependencies

```bash
npm run install:all
```

This installs dependencies for:
- Root project (concurrently)
- Backend (Express, Socket.IO, etc.)
- Frontend (React, Redux, etc.)
- E2E tests (Playwright)

### 3. Start Development Servers

```bash
npm run dev
```

This starts both servers concurrently:
- **Backend**: http://localhost:3001
- **Frontend**: http://localhost:3000

---

## Development Setup

### Backend Development

```bash
# Start backend with hot-reload
npm run dev:backend

# Run backend tests
npm run test:backend

# Lint backend code
npm --prefix backend run lint
```

**Backend Structure:**
```
backend/
├── src/
│   ├── server.js           # Entry point
│   ├── config/             # Configuration
│   ├── controllers/        # HTTP handlers
│   ├── middleware/         # Express middleware
│   ├── routes/             # API routes
│   ├── services/           # Business logic
│   ├── sockets/            # Socket.IO handlers
│   └── utils/              # Utilities
└── __tests__/              # Unit tests
```

### Frontend Development

```bash
# Start frontend development server
npm run dev:frontend

# Run frontend tests
npm run test:frontend

# Build for production
npm run build
```

**Frontend Structure:**
```
frontend/
├── src/
│   ├── App.jsx             # Root component
│   ├── components/         # React components
│   │   ├── common/         # Reusable UI components
│   │   └── game/           # Game-specific components
│   ├── hooks/              # Custom React hooks
│   ├── pages/              # Page components
│   ├── services/           # API services
│   ├── store/              # Redux store
│   │   └── slices/         # Redux slices
│   ├── styles/             # CSS files
│   └── utils/              # Utility functions
└── src/__tests__/          # Unit tests
```

---

## Production Deployment

### Option 1: Single Server Deployment (Recommended for Simple Setups)

1. **Build the Frontend:**

```bash
npm run build
```

2. **Set Environment Variables:**

```bash
export NODE_ENV=production
export PORT=3001
export JWT_SECRET="$(openssl rand -hex 48)"   # keep it stable: see the note below
export CORS_ORIGIN=https://game.example.com
export DATABASE_URL=postgresql://user:password@localhost:5432/combocard
```

In production the server refuses to start without a `JWT_SECRET` of at least 32 characters. Generate it once and store it in `backend/.env`: a new value at each start would invalidate every access token. See [AUTH.md](AUTH.md).

3. **Start the Backend:**

```bash
npm start
```

The backend will automatically serve the frontend build from `frontend/build/`.

4. **(Optional) Use a Process Manager:**

```bash
# Install PM2 globally
npm install -g pm2

# Start with PM2
pm2 start backend/src/server.js --name combocard

# Enable startup script
pm2 startup
pm2 save
```

### Option 2: Separate Frontend and Backend

1. **Deploy Backend:**

```bash
cd backend
npm install --production
NODE_ENV=production PORT=3001 JWT_SECRET=<secret> CORS_ORIGIN=https://game.example.com node src/server.js
```

2. **Deploy Frontend:**

```bash
cd frontend
npm run build
# Serve using nginx, Apache, or a static hosting service
```

If frontend and backend are on different domains, build the frontend with `VITE_API_URL` and `VITE_BACKEND_URL`, and set `COOKIE_SAMESITE=none` on the backend, otherwise the browser does not send the refresh cookie.

### Option 3: Reverse Proxy with Nginx (Recommended on the Internet)

Follow [Going Live on the Internet](#going-live-on-the-internet).

---

## Going Live on the Internet

Browsers talk HTTPS only to Nginx. Nginx forwards everything to Node on `127.0.0.1:3001`, and Node serves both the API and the frontend. The database stays closed inside the server.

```text
Browser --HTTPS--> Nginx :443 --> Node 127.0.0.1:3001 --> PostgreSQL 127.0.0.1:5432
```

> These steps have not been run on a real server yet. Replace `game.example.com` with your domain.

### 1. Prerequisites

- A Linux server (these commands are for Ubuntu) with a public IP address
- A domain, with a DNS `A` record pointing to that IP
- Node.js 20.19 or later
- PostgreSQL 17. To use the `docker-compose.yml` of the repository, **change `POSTGRES_PASSWORD` first**: it applies only when the volume is created, so changing it later has no effect

### 2. Configure the Backend

Generate the secret that signs the access tokens. Anyone who knows it can impersonate any player, so never commit it or reuse it between environments:

```bash
openssl rand -hex 48
```

Create `backend/.env` on the server:

```env
NODE_ENV=production
PORT=3001
JWT_SECRET=<generated value>
DATABASE_URL=postgresql://combocard:<strong-password>@localhost:5432/combocard
CORS_ORIGIN=https://game.example.com
TRUST_PROXY=1
MAIL_PROVIDER=resend
RESEND_API_KEY=<API key of Resend, only to send>
MAIL_FROM=ComboCard <no-reply@game.example.com>
```

```bash
chmod 600 backend/.env
```

| Setting | Why it matters |
|---------|----------------|
| `CORS_ORIGIN` | Without it, the server refuses requests coming from your own site |
| `TRUST_PROXY` | The number of proxies between the visitor and the server: `1` behind Nginx, **`3` on Render behind Cloudflare** (see [TRUST_PROXY](#trust_proxy-behind-proxies)). Without it every user appears to have the IP of the first proxy and they all share the same request and login attempt limits |
| `COOKIE_SECURE` | Not needed: it is already on in production |
| `MAIL_PROVIDER`, `RESEND_API_KEY`, `MAIL_FROM` | The server **does not start** in production without them: every new account is asked for an e-mail and gets a code by mail. See [E-mail](#e-mail-resend) |
| `SUPPORT_EMAIL` | **Optional.** The address where the **reports of a problem** go (the button "Segnala" of the game screen), for example `support@combocard.it`; one address (the server does not start if it is set and is not one). With none, the reports are off: the route answers `503` and the game does not show the button. Each report is an e-mail written with the same provider as the codes; a player can send three an hour. |

Migrations run automatically at startup.

The default request limits fit normal play, so you do not need to set them. See [Rate Limits](#rate-limits).

### 3. Build the Frontend

`VITE_BACKEND_URL` is required. Without it the frontend opens the socket on port 3001, which is closed, and the game stops receiving real-time updates.

```bash
npm run install:all
VITE_BACKEND_URL=https://game.example.com npm run build
```

### 4. Configure Nginx

```bash
sudo apt install nginx
sudo nano /etc/nginx/sites-available/combocard
```

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    listen 80;
    server_name game.example.com;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;

        # Required by the Socket.IO WebSockets
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;

        # Tell the backend who the real client is
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/combocard /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

### 5. Enable HTTPS

Certbot gets a free Let's Encrypt certificate, updates the Nginx configuration and renews the certificate automatically. The DNS record must already work, and ports 80 and 443 must be open.

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d game.example.com
sudo certbot renew --dry-run
```

HTTPS is required for the session too: over plain HTTP the browser discards the `Secure` refresh cookie, and reloading the page asks for the login again.

### 6. Close Everything Else

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
```

Ports 3001 and 5432 stay closed from the outside. Docker can bypass `ufw`, so keep the database port bound to `127.0.0.1`, as `docker-compose.yml` already does.

### 7. Keep the Server Running

```bash
sudo npm install -g pm2
pm2 start backend/src/server.js --name combocard
pm2 save
pm2 startup   # prints a command to copy and run
```

Run a single instance: the state of the active games lives in the memory of one process.

**Stopping it.** On `SIGTERM` or `SIGINT` (a deploy, `pm2 restart`) the server closes the Socket.IO clients **and every open connection**, saves what is pending and exits with 0, with a limit of **10 seconds** (it then exits with 1 and says so in the log: platforms such as Render give about 30 seconds before `SIGKILL`). Without closing the connections, a browser that keeps polling kept the old process alive next to the new one, and its clients got "unknown session" (400) for a long time after a restart. The log lines are `👋 SIGTERM received…` and `💤 Process terminated`.

### 8. Verify

- [ ] `https://game.example.com` opens with the padlock
- [ ] After the login, reloading the page keeps you logged in
- [ ] With two browsers, drawn cards appear on both: this confirms that the WebSockets work
- [ ] `https://game.example.com/api/health` answers `success`
- [ ] `https://game.example.com/api/health/detailed` shows `database.enabled: true` and `pendingWrites: 0`

### Rate Limits

The limits apply per IP address, in production only. Players behind the same public IP address, for example at home or in an office, share them.

| Limit | Default | Setting |
|-------|---------|---------|
| All `/api/` requests | 3000 every 15 minutes | `RATE_LIMIT_MAX_REQUESTS`, `RATE_LIMIT_WINDOW_MS` |
| Registration | 10 per minute | Fixed |
| Failed logins | 10 per minute | Fixed |

The client polls the server while waiting: every 3 seconds in the hall and every 2 seconds in a lobby, so up to 450 requests every 15 minutes per player. The default covers about 6 players on the same IP address. If players get HTTP 429 in normal use, raise `RATE_LIMIT_MAX_REQUESTS` by 450 for each additional player.

A `backend/.env` copied from an older example may still contain `RATE_LIMIT_MAX_REQUESTS=100`, which blocks a player after a few minutes: remove that line or update the value.

### Updates and Backups

```bash
git pull
npm run install:all
VITE_BACKEND_URL=https://game.example.com npm run build
pm2 restart combocard
```

Nothing backs up the database automatically. As a start, schedule a daily dump and copy it off the server:

```bash
docker compose exec -T postgres pg_dump -U combocard combocard > "combocard-$(date +%F).sql"
```

### Creating the First Admin

No route makes an admin: it is done from the terminal of the server, after the first deploy.

1. Register your own account on the site, like any player.
2. On the server, run the script with the same `.env` as the backend, so with the production `DATABASE_URL`:
   ```bash
   npm --prefix backend run admin:promote -- <username>
   # with Docker:
   docker compose exec backend npm run admin:promote -- <username>
   ```
3. It answers `<username> is now an admin.` The account can use the admin area at once, without logging in again.

The same command is the way out if no admin is left, and `--demote` makes an admin a player again (the last admin cannot be demoted). Every change is written in the audit log as done by the system. The script needs a shell on the server, or a one-off command of the hosting platform, with the production `DATABASE_URL`: there is no other way to create an admin. If the server has not been restarted since the update, run `npm run db:migrate` first. Details in [AUTH.md](AUTH.md).

### Recovering the collections lost by the statistics bug (once)

Before the fix of the statistics, "Torna alla hall" at the end of a game removed the player from the saved game and with them the collections they had won: "Partite con almeno una collezione" and "Collezioni ottenute" counted zero for those games. The saved game still has the winner of each collection and the movements say who paid the fee, so the players and their collections can be put back. It is a one-time job, for the games finished before the fix.

1. **Take a copy of the database first** (on Neon, a branch of the database is enough).
2. **Check, without writing**, with the `DATABASE_URL` on the command line (never in a file):

   ```bash
   DATABASE_URL='postgres://…' npm --prefix backend run db:recover-collections
   ```

   It prints the games read, the games to fix, the players put back and the collections recovered per type.
3. **Write**, in one transaction, adding `--apply`:

   ```bash
   DATABASE_URL='postgres://…' npm --prefix backend run db:recover-collections -- --apply
   ```

It only adds what is missing in the `state` of the **finished** games (the players who left get `id`, `name`, `collezioni` and `ricostruito: true`; the creator goes first). It removes nothing, does not touch credits, movements or games that are not finished, and running it again changes nothing.

### TRUST_PROXY behind proxies

The limits of requests and of login attempts count by IP address, and the log of the server and the registration limit use it too. Behind a proxy the server sees the address of the proxy, not the one of the visitor, unless `TRUST_PROXY` says how many proxies to believe: the server then reads the address from the `X-Forwarded-For` header, skipping that many hops from its side.

| Setup | `TRUST_PROXY` |
|-------|---------------|
| Directly on the internet, no proxy (also the default) | `0` |
| Behind Nginx (see [Going Live](#going-live-on-the-internet)) | `1` |
| **Render behind Cloudflare** (the setup of combocard.it: visitor → Cloudflare → Render → server) | **`3`** |

**The number must be exact.** Too low, and every visitor looks like a proxy address: all of them share the same limits, and "Too many failed login attempts" appears for everybody. Too high, and the server believes an address that the visitor wrote in `X-Forwarded-For`: anybody could change its IP at will and walk round the limits.

The value `3` was measured on the real site on 29 November 2026 (with a temporary endpoint that was then removed). **Measure it again if the chain changes**: Cloudflare turned to "DNS only", another proxy or CDN, a change of host. How: deploy a temporary, unmerged branch with an endpoint that answers `req.ip`, `req.ips`, `X-Forwarded-For` and `CF-Connecting-IP`, call it from a browser whose public address you know (for example from a search of "my IP"), and choose the `TRUST_PROXY` for which `req.ip` is that address. Never leave that endpoint on the site, and delete the branch afterwards.

### E-mail (Resend)

The server sends one kind of message: the code of 6 digits that verifies the e-mail of an account and the one that recovers a forgotten password. It sends it with [Resend](https://resend.com) over HTTPS, because Render and many hosts block the SMTP ports.

1. Create an account on Resend, **add your domain** and choose a region (the region decides where the messages are sent from, **not** where Resend keeps its data: account data, metadata and logs stay in the United States, as the privacy notice says).
2. Copy the DNS records that Resend shows for the domain (DKIM and the others) into the DNS of the domain, **as they are shown**. On Cloudflare create them as "DNS only" (grey cloud). Do not touch the `MX` records of the mailbox: they are the ones of OVHcloud and the mail of the domain depends on them. If Resend asks for an `SPF` record on the main domain, **join** it to the one that already exists (`include:` of both): a domain can have only one. Add a `DMARC` record too, for example `v=DMARC1; p=none; rua=mailto:privacy@combocard.it`, and look at the reports before you tighten it.
3. Wait until Resend says the domain is verified, then create an API key with only the permission to send.
4. Set `MAIL_PROVIDER=resend`, `RESEND_API_KEY` and `MAIL_FROM` (an address of the verified domain, for example `ComboCard <no-reply@game.example.com>`) in `backend/.env`.
5. Register a test account with an address you read and check that the code arrives (also in the junk folder): if it does not, the player can ask for another one after 60 seconds, and the server writes `Could not send the verification code of player …` (or `… password recovery code …`) in the log (never the address).

**What the message looks like.** Each message goes out in two versions, the text and a page (HTML) with the look of the site: a band with the name, the code in a big box, how long it lasts, what to do if it was not asked for, and a foot that says that the credits are play money. The layout is in `backend/src/services/mailLayout.js` and the words are in `emailCode.service.js`. It is made of tables and styles in line and asks nothing of the mail client: **no image, no link, no script**. The preview that the phone shows before the message is opened is neutral ("Il tuo codice di verifica ComboCard"): the code is not read on the lock screen. To see the messages, run `npm --prefix backend run mail:preview`: it writes them in `backend/mail-preview/` (not in the repository) and you open `index.html` in the browser, which shows them at the width of a computer and of a phone. With `-- --to <address>` the two messages are also sent to that address **through Resend**, to see them in a real inbox (Gmail, Apple Mail, Outlook): do it after changing the layout. It needs `MAIL_PROVIDER=resend`, `RESEND_API_KEY` and `MAIL_FROM`; on a computer that does not have them in `backend/.env` (they are usually only on the server) give them on the command line, for that one command: `MAIL_PROVIDER=resend RESEND_API_KEY=<key> MAIL_FROM='ComboCard <no-reply@your-domain>' npm --prefix backend run mail:preview -- --to <address>`. With any other provider nothing is sent, and the command says so instead of pretending.

For a rehearsal on a real server **without** Resend, `MAIL_PROVIDER=console` with `MAIL_ALLOW_CONSOLE=true` writes the messages in the log of the server: the codes are readable by whoever reads the log, so use it only for a short test. **Never** `MAIL_PROVIDER=memory` with `MAIL_ALLOW_MEMORY=true`: it is for the end-to-end tests and shows every code at `/api/test/outbox` to anybody.

The free plan of Resend (3,000 messages a month, 100 a day) is enough for the verification codes of a small game: when the limit is reached the registration still works, with `codeSent: false`, and the players ask for the code again later.

### The app that can be installed (PWA)

The build is an installable app: on Android (Chrome) and iOS (Safari, "Condividi" → "Aggiungi a Home") it opens full screen with the icon of the game. It is **not** playable offline (the game is real time): the service worker makes it installable and quick to open, nothing more.

- **What is in the build:** `manifest.webmanifest` (name, colours of the night of the table, icons), the icons in `icons/` (192 and 512, the same two "maskable", `apple-touch-icon`), `favicon.svg`, the service worker `sw.js` and the polite page `offline.html` ("Serve la connessione per giocare", with "Riprova"). The logo is drawn by hand as an SVG (`frontend/public/icons/icon.svg`); `node frontend/scripts/make-icons.mjs` draws the icons from it again (the files are committed: it is run only when the logo changes).
- **What the worker keeps:** the code, the style and the icons (files with a hash), and the images of the deck once they are asked for (60 days, at most 200). **Never** the API and the socket: network only, whatever the origin (`frontend/src/sw/rules.js`, with its tests). Not the page itself: `index.html` is always asked to the network, so a deploy is seen at once.
- **Updates:** a new version waits. The app tells the player ("Nuova versione disponibile · Ricarica · Più tardi"), who decides when; during a game in progress there is no button, only "Aggiorna quando la partita finisce". An app that is never closed looks for a new version every hour.
- **What the server must do** (the Node server of Option 1 does it, `backend/src/utils/frontend.static.js`): answer `Cache-Control: no-cache` for `index.html`, `sw.js`, `manifest.webmanifest` and `offline.html` (a worker that stayed in the cache for days would never be replaced); `public, max-age=31536000, immutable` for `assets/` (files with a hash); and **404 for a path that has an extension and does not exist** (the page of the app would be taken by the browser for the worker or an icon, and the app would not install). With Nginx in front of the Node server, do not override these headers.
- **Only on a single origin:** the app is supported when the backend serves the frontend (Option 1, or Nginx in front of it). With the frontend and the backend on different domains (Option 2) the cookie of the session is a third-party cookie, which iOS blocks, and the worker cannot be relied on: it works, but it is not supported.
- **On iOS** the app added to the Home has storage separate from Safari: the first access from the app asks for the login; then the cookie lasts as long as the refresh token (7 days). Check it on a real device after a deploy.
- **The invitation to install:** "Info e contatti" (and nowhere else: nothing interrupts who is playing) has the section "Installa l'app". Where the browser sends `beforeinstallprompt` (Chrome on Android and on a computer) it is a button that opens the invitation of the browser; on iOS, where Safari has none, the three steps of "Aggiungi a Home"; nothing if the app is already open as an app (`display-mode: standalone`) or was just installed. The event of the browser arrives early and only once, so the app keeps it from its start (`frontend/src/services/installaApp.js`).
- **When the app comes back in front** (a phone that was locked, an installed app brought back) the socket of the game connects again at once and the game is read again (see `docs/GAME_DESIGN.md`, "The state of the connection").
- **After a deploy,** check on a phone: install (with the button on Android, with the steps on iOS), open from the icon, log in, close and open again without a new login, lock the phone for a few minutes and open it again in a game, and (with the app open) that the new version is offered.

### Maintenance and announcements

An admin turns the maintenance on from the Amministrazione screen, tab "Avvisi" (or `PUT /api/admin/maintenance`), with the message the players read and, if wanted, the time it should end (only an information: the admin turns it off). While it is on, nobody new registers and nobody creates, joins or starts a game; the games already in progress finish, the registered players can still log in and an admin works as always. A visitor sees a maintenance screen. To warn the players beforehand, publish an announcement first (same tab, or `PUT /api/admin/announcement`): it shows as a banner to everybody who is connected and to who comes in. `GET /api/health` tells `maintenance: true/false`, and `GET /api/status` is public. A full game that was waiting starts by itself when the maintenance is turned off.

### Before Opening to the Public

- **Legal texts:** the privacy notice and the terms of use show "[da indicare]" for what is not set yet. The e-mail of the app (`email` in `frontend/src/config/contatti.js`, `info@combocard.it`) and the one for the privacy (`emailPrivacy` in `frontend/src/config/legale.js`, `privacy@combocard.it`) are set, and so are the providers (`fornitori`: Render, Neon, Cloudflare and OVHcloud, with country, role and where the data is) and how long Render keeps the server logs (`conservazioneLog`, 7 days). What Cloudflare keeps (`conservazioneCloudflare`: no log of the requests, free plan, none switched on) and how long Neon keeps the history of the database for the restore (`conservazioneBackup`: 6 hours, free plan) are set too: if the plan or the settings change, change them. The day the texts come into force is set too (`vigenteDal` in `legale.js`, 28 November 2026): if the site is published later, change it, then build the frontend again. When the app starts to send e-mails (#44) add Resend to `fornitori` and update the notice. `node .claude/skills/controllo-documentazione-release/scripts/check-docs.mjs --release` stops the release while one is missing. The texts do not replace a legal opinion: have them reviewed.
- **TRUST_PROXY:** `TRUST_PROXY=3` on Render (behind Cloudflare), see [TRUST_PROXY](#trust_proxy-behind-proxies). Without it, all the visitors share the limits of one address.
- **Compliance documents:** the register of the processing ([REGISTRO_TRATTAMENTI.md](REGISTRO_TRATTAMENTI.md)) and the procedure for the requests of the users and of the authorities ([RICHIESTE_UTENTI.md](RICHIESTE_UTENTI.md)). Before publishing, check that the data processing agreement of each provider is **active and saved** (Render, Neon, Cloudflare, Resend, OVHcloud), confirm the criteria of the yearly review and read the terms of Neon. Once a year, by 28 November, do the review that the register describes (the privacy notice promises it).
- **Players already registered:** at the first access after the update they see a screen to accept the terms of use before they can create or join a game or take credits; a game in progress is not interrupted.
- **Free credits:** the cash desk adds credits without any payment, which is fine only as long as they have no real value.
- **E-mail:** `MAIL_PROVIDER=resend` with the key and the sender (see [E-mail](#e-mail-resend)), the domain verified on Resend and a test registration that received its code. **Resend** is among the providers of the privacy notice (outside the European Economic Area), and the terms have a new version, so who is already registered accepts again.
- **Forgotten passwords:** a player with a verified e-mail recovers the password from the login ("Password dimenticata?", with a code sent by e-mail: see [AUTH.md](AUTH.md)). Without a verified address the player still depends on an admin, who resets it with a temporary password. Do the whole recovery on the real site before opening it (right after the test registration).

---

## Docker Deployment

### Using Docker Compose

> The `docker-compose.yml` in the repository only starts PostgreSQL for local development, and the repository has no Dockerfiles. The steps below are a template to containerize the whole application: they have not been tested, and they use a separate file so that the existing one is not overwritten. These services also need `JWT_SECRET`, `CORS_ORIGIN` and `DATABASE_URL`.

1. **Create `docker-compose.prod.yml`:**

```yaml
version: '3.8'

services:
  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
    ports:
      - "3001:3001"
    environment:
      - NODE_ENV=production
      - PORT=3001
    restart: unless-stopped

  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile
    ports:
      - "3000:80"
    depends_on:
      - backend
    restart: unless-stopped
```

2. **Create Backend Dockerfile (`backend/Dockerfile`):**

```dockerfile
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY src ./src

EXPOSE 3001

CMD ["node", "src/server.js"]
```

3. **Create Frontend Dockerfile (`frontend/Dockerfile`):**

```dockerfile
FROM node:20-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM nginx:alpine

COPY --from=build /app/build /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
```

4. **Run with Docker Compose:**

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

---

## Testing

### Unit Tests

```bash
# Run all unit tests
npm test

# Run with coverage
npm run test:coverage

# Run only backend tests
npm run test:backend

# Run only frontend tests
npm run test:frontend
```

### End-to-End Tests

```bash
# Install Playwright browsers (first time)
npm run e2e:install

# Run all E2E tests
npm run test:e2e

# Run E2E tests with browser visible
npm run test:e2e:headed

# Run E2E tests in interactive UI mode
npm run test:e2e:ui

# Run only smoke tests
npm run test:e2e:smoke
```

### E2E Test Prerequisites

Before running E2E tests, ensure both servers are running:

```bash
# Terminal 1: Start backend
npm run start:backend:e2e

# Terminal 2: Start frontend (production build)
npm run build
npx serve -s frontend/build -l 3000

# Terminal 3: Run E2E tests
npm run test:e2e
```

`start:backend:e2e` runs the backend with `RATE_LIMIT_DISABLED=true` to avoid 429
responses during high-volume test runs.

---

## CI/CD Pipeline

The project includes GitHub Actions workflows for automated testing and deployment.

### CI Workflow (`.github/workflows/ci.yml`)

Runs on every push and pull request:

1. **Lint**: Checks code style (ESLint)
2. **Test Backend**: Runs backend unit tests with coverage
3. **Test Frontend**: Runs frontend unit tests with coverage
4. **Build**: Creates production build
5. **Security Audit**: Checks for vulnerabilities

### E2E Workflow (`.github/workflows/e2e.yml`)

Runs on every push and pull request:

1. **Full E2E Tests**: Runs all Playwright tests on all browsers
2. **Smoke Tests**: Quick validation on Chromium only

Both serve the production build of the frontend with `serve` (`-c ../../e2e/serve.json`: the file `offline.html` must be served as a file, not as a clean URL). The tests of the game run with the service worker blocked (`serviceWorkers: 'block'` in `playwright.config.js`); only `tests/ui/pwa.spec.js` allows it, and it is skipped on the development server of Vite, which has none.

### Viewing Test Results

- Test reports are uploaded as artifacts
- Access them from the GitHub Actions run summary
- Playwright HTML reports available for E2E tests

---

## Environment Variables

### Backend (`backend/.env`)

```env
# Server Configuration
NODE_ENV=development
PORT=3001

# CORS (comma-separated allowlist; supports wildcard patterns using '*')
# Examples:
# - Local dev only:
#   CORS_ORIGIN=http://localhost:3000,http://localhost:3001
# - Local dev + any device in 192.168.1.x subnet:
#   CORS_ORIGIN=http://localhost:3000,http://localhost:3001,http://192.168.1.*:3000
CORS_ORIGIN=http://localhost:3000,http://localhost:3001,http://192.168.1.*:3000

# Authentication: required in production, at least 32 characters (openssl rand -hex 48)
JWT_SECRET=change-me
# Number of reverse proxies in front of the server, for example 1 with Nginx
TRUST_PROXY=0

# Database (without it, data is kept in memory and lost on restart)
DATABASE_URL=postgresql://user:password@localhost:5432/combocard
DATABASE_POOL_MAX=10

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=3000

# Game (the values in backend/.env.example are the defaults)
# Seconds between two draws. With PostgreSQL the wait is a game setting that an admin changes
# (default 8): this variable only gives the first value when the server runs without a database
DRAW_COOLDOWN_SECONDS=8
# Seconds a player has to draw when the game is played by turns; then the card is drawn
# by itself and the player gets a yellow card (the second time, a red one)
DRAW_TURN_SECONDS=60
# Share of the pot for each collection: PRIZE_TRIS, PRIZE_SEQUENZA, PRIZE_SCOPA, PRIZE_NAPOLA, PRIZE_COMBOCARD_REALE
```

Run **one instance** of the server: the games in progress and the timers of the turns live in its memory (the database keeps the state, and after a restart the timers are armed again for the games in progress), so two instances would not share them.

### Frontend (`frontend/.env`)

```env
# API URL (optional; defaults to /api via the Vite dev proxy)
VITE_API_URL=/api

# Socket/Backend URL (used for Socket.IO)
VITE_BACKEND_URL=http://localhost:3001

# Environment
```

### E2E Tests (`e2e/.env`)

```env
# Test URLs
E2E_BASE_URL=http://localhost:3000
E2E_API_URL=http://localhost:3001
```

---

## Troubleshooting

### Common Issues

#### 1. Ports Already in Use

```bash
# Check what's using port 3000 or 3001
lsof -i :3000
lsof -i :3001

# Kill the process
kill -9 <PID>
```

#### 2. WebSocket Connection Fails

- Ensure the backend server is running
- Check CORS configuration
- Verify proxy settings in `frontend/package.json`
- Check firewall rules

#### 3. LAN / Multi-device Testing

- Prefer using a wildcard allowlist for LAN origins to avoid enumerating every device IP:
  - `CORS_ORIGIN=http://localhost:3000,http://localhost:3001,http://192.168.1.*:3000`
- If the frontend is opened via IP (e.g. `http://192.168.1.42:3000`), that exact origin must be allowed.
- Restart the backend after changing `.env`.

**Quick verification (simulate LAN Origin locally):**

```bash
curl -s -o /dev/null -w "HTTP %{http_code}\n" \
  -H "Origin: http://192.168.1.42:3000" \
  http://localhost:3001/api/health
```

Expected: `HTTP 200` if allowed; `HTTP 500` if blocked.

#### 3. Build Fails

```bash
# Clear npm cache
npm cache clean --force

# Remove node_modules and reinstall
rm -rf node_modules backend/node_modules frontend/node_modules
npm run install:all
```

#### 4. E2E Tests Fail to Start

```bash
# Ensure Playwright browsers are installed
npm run e2e:install

# Check if servers are accessible
curl http://localhost:3000
curl http://localhost:3001/api/health
```

#### 5. Frontend Build Issues

```bash
# Check Node version
node --version  # Should be >= 20.19

# Try with clean cache
cd frontend
rm -rf node_modules build
npm install
npm run build
```

#### 6. Server Exits at Startup

- `JWT_SECRET must be set`: set a value of at least 32 characters in `backend/.env`.
- `Could not initialize the database`: check `DATABASE_URL` and that PostgreSQL is running.

#### 7. Login Is Lost When Reloading the Page

The browser is discarding the refresh cookie. The site must use HTTPS. To try a production build over plain HTTP, for example on a local network, set `COOKIE_SECURE=false`.

#### 8. All Users Get "Too Many Failed Login Attempts"

Set `TRUST_PROXY` to the number of reverse proxies in front of the server: `1` behind Nginx, `3` on Render behind Cloudflare (see [TRUST_PROXY](#trust_proxy-behind-proxies)).

#### 9. Players Get HTTP 429 During Normal Use

Check `RATE_LIMIT_MAX_REQUESTS` and `TRUST_PROXY`. See [Rate Limits](#rate-limits).

#### 10. Requests Fail With HTTP 500 and "CORS blocked" in the Logs

The address in the browser must be listed in `CORS_ORIGIN`, with the same protocol and port.

### Getting Help

- Check the [README.md](../README.md) for general information
- Review [GAME_DESIGN.md](./GAME_DESIGN.md) for game mechanics
- Open an issue on GitHub for bugs

---

## Security Notes

1. **Never commit `.env` files** - Use `.env.example` as template
2. **Use HTTPS in production** - Terminate TLS at the reverse proxy
3. **Keep dependencies updated** - Run `npm audit` regularly
4. **Use rate limiting** - Already configured in backend middleware
5. **Validate all input** - Use the validation middleware
6. **Keep `JWT_SECRET` private** - Anyone who knows it can impersonate any player. Changing it invalidates all access tokens, while refresh tokens keep working

---

## Performance Optimization

### Frontend

- **Code Splitting**: React lazy loading for routes
- **Asset Optimization**: Webpack minification in production build
- **Caching**: Configure browser caching headers

### Backend

- **Compression**: Enabled via `compression` middleware
- **Rate Limiting**: Prevents abuse
- **Efficient WebSocket**: Socket.IO with Redis adapter for scaling

### Production Checklist

- [ ] Set `NODE_ENV=production`
- [ ] Set a private `JWT_SECRET`, at least 32 characters
- [ ] Set `DATABASE_URL`, with a strong password
- [ ] Set `TRUST_PROXY` when behind Nginx
- [ ] Check that `RATE_LIMIT_MAX_REQUESTS` is not set to an old low value
- [ ] Build the frontend with `VITE_BACKEND_URL`
- [ ] Keep ports 3001 and 5432 closed from the outside
- [ ] Enable HTTPS/TLS
- [ ] Configure proper CORS origins
- [ ] Set up monitoring (PM2, logging)
- [ ] Configure backup strategy
- [ ] Set up health checks
- [ ] Enable gzip compression
- [ ] Configure CDN for static assets
