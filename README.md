# ComboCard Game 🎴

An Italian card game with real-time multiplayer support, built with modern web technologies.

## 🎮 Game Overview

ComboCard is a multiplayer card game using the Italian deck (40 cards with suits: Spade ⚔️, Coppe 🏆, Denari 💰, Bastoni 🪵). Players compete to complete collections and win prizes from the pot.

### Collections
| Collection | Description | Prize |
|------------|-------------|-------|
| **Tris** 🎯 | 3 cards of same value | 10% of pot |
| **Sequenza** 📊 | 4 consecutive cards | 15% of pot |
| **Scopa** 🎴 | 5 cards of same suit | 20% of pot |
| **Napola** 💎 | Tris + Pair (full house) | 25% of pot |
| **Combocard Reale** 👑 | 4 consecutive same suit | 30% of pot, ends the game |

The shares are the defaults and can be changed with the `PRIZE_*` variables (see `backend/.env.example`).

### Jolly System
Each player has one Jolly that can turn a card of the sheet into the card needed to complete a collection (when only that card is missing), as long as that card is not already in the player's sheet. The Jolly never ends a game: it is not used for the Combocard Reale, nor when the new card would complete it. While a player chooses, the draws are paused. Use it strategically!

### Additional Gameplay Features
- **Installable app (PWA)**: "Aggiungi a Home" on Android and iOS, full screen, with its icon; an invitation to install it in "Info e contatti" (a button on Android, the steps of Safari on iOS); in the hall, **"Invita gli amici a scaricare l'app"** hands the phone a short text (download ComboCard, open the link, add it to the Home screen) and the link of the home page, or copies them (nothing of the player, no prize); a link "Installa" in the hall opens "Info e contatti" where the app can be installed; a new version is offered to the player and never applied in the middle of a game; the socket connects again at once when the app comes back in front; it is not playable offline ([how it works](docs/DEPLOYMENT.md#the-app-that-can-be-installed-pwa))
- **Private games** with a **short code** (`AB-123-CD`) that the lobby shows big, with "Copia codice" and "Condividi" (the text and a link that opens the code); the wrong codes are limited
- **Max players** per game (2–10) with **auto-start** when the table is full
- **Drawing by turns**: the creator chooses who draws, every player in turn (default in the app) or only the creator. The player on turn has 60 seconds, with a countdown for everybody and beeps in the last five seconds; if the time runs out the card is drawn automatically and the player gets a yellow card, then a red card (no more draws until the end of the game)
- **Draw cooldown**: 8-second delay between card draws, kept by the server (a draw too soon gets a 429)
- **Game settings** (players, entry fee, Jolly, wait between draws) changeable by an admin from the Amministrazione screen ("Parametri" tab), with a reason and an audit trail; each game keeps the settings it was created with; the app reads them from the server (new game form, wait between draws, Jolly countdown, rules) and never repeats the numbers
- **Sounds**: the creator can switch the game sounds on or off, and each player can mute them
- **Zoom** of the cards of the sheet and of the drawn ones, and an **history and personal statistics** page for each player
- **Remaining prize distribution**: undistributed prizes are split evenly at game end
- **Take credits** ("Prendi crediti", play money) with preset cuts and reset: the credits are free and have no real value ([the rule](docs/CREDITI_DI_GIOCO.md))
- **Real-time player list** and live token updates

### Accounts and information
- **Registration** with a name, a password, an **e-mail verified with a code** (sent with Resend) and the declaration of being **at least 18 years old**; the privacy notice and the terms of use are accepted at the registration (and again when their version changes)
- **Forgotten password**: recovered by the player with a code sent to the verified e-mail; an admin can still reset it with a temporary password
- **Announcements** to all the players and a **maintenance mode** that an admin turns on from the Amministrazione screen ("Avvisi" tab)

## 🏗️ Architecture

This project follows the **MVC architecture** with clear separation of concerns:

```
combocard-game/
├── backend/                    # Express.js server
│   ├── src/
│   │   ├── config/            # Environment configuration
│   │   ├── controllers/       # Request handlers
│   │   ├── middleware/        # Express middleware
│   │   ├── routes/            # API route definitions
│   │   ├── services/          # Business logic
│   │   ├── sockets/           # Socket.IO handlers
│   │   ├── utils/             # Utility functions
│   │   └── server.js          # Entry point
│   └── package.json
│
├── frontend/                   # React application
│   ├── src/
│   │   ├── components/        # React components
│   │   │   ├── common/        # Reusable UI components
│   │   │   └── game/          # Game-specific components
│   │   ├── config/            # Frontend configuration
│   │   ├── hooks/             # Custom React hooks
│   │   ├── pages/             # Page components
│   │   ├── services/          # API service layer
│   │   ├── store/             # Redux store & slices
│   │   ├── styles/            # CSS styles
│   │   └── utils/             # Utility functions
│   └── package.json
│
├── docs/                       # Documentation
└── package.json               # Root package.json
```

## 🛠️ Tech Stack

### Backend
- **Runtime**: Node.js 20.19+
- **Framework**: Express.js 5
- **Real-time**: Socket.IO 4.8
- **Security**: Helmet, CORS, Rate Limiting
- **Validation**: Joi
- **Database**: PostgreSQL (`pg`), see [docs/DATABASE.md](docs/DATABASE.md)
- **Logging**: Morgan
- **Development**: Nodemon, ESLint, Jest

### Frontend
- **Framework**: React 19
- **State Management**: Redux Toolkit
- **Routing**: screens switched by the app state (no router library)
- **Styling**: Tailwind CSS 3
- **Icons**: Lucide React
- **Real-time**: Socket.IO Client
- **HTTP Client**: Fetch API (abstracted)

## 🚀 Getting Started

### Prerequisites
- Node.js 20.19.0 or higher
- npm 9.0.0 or higher
- PostgreSQL 17 (optional): without `DATABASE_URL`, data stays in memory and is lost on restart

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd combocard-game

# Install all dependencies (root, backend, frontend, e2e)
npm run install:all
```

### Development

```bash
# Start both backend and frontend in development mode
npm run dev

# Or start them separately:
npm run dev:backend   # Backend on port 3001
npm run dev:frontend  # Frontend on port 3000
```

### Production

```bash
# Build the frontend
npm run build

# Start the production server
npm start
```

## 📡 API Endpoints

### Auth Routes
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Create an account (with an e-mail and the acceptance of the terms of use) and start a session |
| POST | `/api/auth/login` | Start a session |
| POST | `/api/auth/refresh` | Get a new access token from the refresh cookie |
| POST | `/api/auth/logout` | End the session on this device |
| POST | `/api/auth/password` | Change your password (needed after an admin reset it) |
| PUT | `/api/auth/email` | Set or change your e-mail address (asks for the password); the new one is not verified until the code that is sent to it comes back |
| POST | `/api/auth/email/code` | Send another code to verify the address (not before 60 seconds) |
| POST | `/api/auth/email/verify` | Verify the address with the code that came by e-mail |
| POST | `/api/auth/password/forgot` | Ask for the code to recover a forgotten password (the answer is always the same) |
| POST | `/api/auth/password/reset` | Choose a new password with the code: every session of the account ends |
| DELETE | `/api/auth/account` | Delete your own account (asks for the password) |

All the routes below require `Authorization: Bearer <access token>`. The acting player always comes from the token. See [docs/AUTH.md](docs/AUTH.md).

### Player Routes
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/players/:playerId` | Get your own player |
| POST | `/api/players/:playerId/tutorial-seen` | The player saw the tutorial (finished or skipped): saved the first time only |
| POST | `/api/players/:playerId/accept-rules` | Confirm that you read the essential of the rules (once; a game does not start until all its players have) |
| POST | `/api/players/:playerId/accept-terms` | Accept the terms of use, with the version of the texts you saw (creating or joining a game and taking credits need it) |
| POST | `/api/players/:playerId/take-credits` | Take game credits (play money) for your own player |

### Game Routes
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/games/lobby` | List public waiting games |
| POST | `/api/games` | Create a new game (the rhythm, `ritmo`: `tranquillo`, `normale` or `veloce`, chooses the wait between the cards and the limit of the turn; without it Normale) |
| GET | `/api/games/:gameId` | Get a game you created or joined |
| POST | `/api/games/:gameId/join` | Join a game |
| POST | `/api/games/join-by-code` | Join a game with its short code (`AB-123-CD`) or with its id; the failed attempts are limited |
| POST | `/api/games/:gameId/rematch` | Rigioca: from a finished game, a new game by invitation with the same players and rules (one who stayed until the end; one rematch for each game) |
| POST | `/api/support/report` | The player reports a problem of connection ("Segnala"): the data of the device go by e-mail to `SUPPORT_EMAIL` (3 an hour for each player; `503` if there is no address) |
| POST | `/api/games/:gameId/rematch/decline` | An invited player gives the rematch up (the id of the new game): out of the invited, a seat less; if the ones left are all in it starts, if nobody is left it is deleted |
| GET | `/api/games/rematch-invites` | The invitations to a rematch that the player has now |
| POST | `/api/games/:gameId/start` | Start the game (creator only) |
| POST | `/api/games/:gameId/pause` | The creator pauses the game (no card, no time limit and no Jolly until it is taken up) |
| POST | `/api/games/:gameId/resume` | The creator takes the game up again |
| POST | `/api/games/:gameId/draw` | Draw a card (the creator, or the player on turn when the game is played by turns) |
| POST | `/api/games/:gameId/claim` | Claim a collection |
| POST | `/api/games/:gameId/jolly/start` | Declare the jolly for a collection: draws are paused for up to 30 seconds while the player chooses the card |
| POST | `/api/games/:gameId/jolly/cancel` | Give the jolly choice up (only the player who is choosing) |
| POST | `/api/games/:gameId/jolly` | Use the jolly card (ends the pause) |
| POST | `/api/games/:gameId/leave` | Leave a game |

### Settings Routes
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/settings` | The game settings in force, with their limits and defaults, and the three rhythms of a game with their numbers (`ritmi`) |

### Personal Routes
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/me/movements` | Your own history of credit movements (`page`, `limit`, `type`, `from`, `to`) |
| GET | `/api/me/stats` | Your own statistics (needs the database) |

### Admin Routes
Under `/api/admin`, for accounts with the admin role only: users (list, edit, adjust credits, suspend, close sessions, reset password, delete), games (list, cancel), game settings (read, change), status, statistics and the audit log. See [docs/AUTH.md](docs/AUTH.md).

### Status and Notices
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/status` | Public: the maintenance mode and the announcement that is visible now |
| GET / PUT / DELETE | `/api/admin/notices`, `/api/admin/announcement`, `/api/admin/maintenance` | Admin: read both, publish or withdraw the announcement, turn the maintenance on or off (see [docs/AUTH.md](docs/AUTH.md)) |

### Health Routes
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health check |
| GET | `/api/health/detailed` | Health check with details |

## 🔌 Socket Events

### Client → Server
- `joinGame`: Join a game room
- `leaveGame`: Leave a game room

### Server → Client
- `playerJoined`: New player joined
- `playerLeft`: Player left
- `gameStarted`: Game started, sent to each player with their own view of the game
- `cardDrawn`: Card was drawn
- `partitaInPausa` / `partitaRiprende`: The creator paused the game / the game goes on (the creator took it up, left, or was away for five minutes)
- `turnoEstrazione`: A new turn to draw has started
- `ammonizione`: A player got a yellow or red card for not drawing in time
- `cardCovered`: Card was covered on the grid of the player who receives it
- `collezioneVinta`: Collection won
- `gettoniAggiornati`: Player tokens updated
- `premiRimanentiDivisi`: Remaining prizes split
- `jollyInCorso` / `jollyAnnullato` / `jollyUsato`: Jolly being chosen / given up / used
- `regoleConfermate`: A player confirmed the rules
- `gameFinished`: Game ended
- `rigiocaRifiutata`: an invited player gave a rematch up (`gameId`, `name`, `maxPlayers`), to the ones in the new game
- `rigiocaProposta` / `rigiocaScaduta`: a rematch was proposed to the player (new game, creator, fee, time left) / its invitation ended (`gameId`, and `motivo: "annullata"` when the creator left the new game alone before the time was over)
- `gameCancelled`: Game cancelled by an admin
- `sessionEnded`: The session of the player was closed
- `avviso`: The announcement for all the players changed (the one visible now, or `null`)
- `manutenzione`: The maintenance mode was turned on or off

## 🧪 Testing

```bash
# Run all tests
npm test

# Run backend tests only
npm run test:backend

# Run frontend tests only
npm run test:frontend

# Run E2E tests (Playwright)
npm run test:e2e

# Run the database integration tests too (they drop the tables: use a dedicated database)
TEST_DATABASE_URL=postgresql://user:password@localhost:5432/combocard_test npm run test:backend
```

## 🔧 Environment Variables

### Backend (.env)
The complete list, with comments, is in `backend/.env.example` (database, `JWT_SECRET`, session lifetimes, rate limits, credits, draw cooldown and turn time, prize shares). The most common ones:
```bash
PORT=3001
NODE_ENV=development
# CORS allowlist (comma-separated). Supports wildcard patterns using '*'.
# Examples:
# - Allow local dev + any device in the 192.168.1.x subnet
# - Keep this strict in production (avoid broad wildcards on public networks)
CORS_ORIGIN=http://localhost:3000,http://localhost:3001,http://192.168.1.*:3000
```

### Frontend (.env)
```bash
# API base URL (optional). Defaults to /api via the Vite dev proxy
VITE_API_URL=/api
# Socket/Backend URL (used for Socket.IO)
VITE_BACKEND_URL=http://localhost:3001
```

### LAN / Multi-device note
If you open the frontend from another device on the same network (e.g. http://192.168.1.42:3000):
- Ensure the backend is reachable from the LAN (firewall/port forwarding as needed)
- Ensure `CORS_ORIGIN` includes the device origin. Wildcards help avoid enumerating every IP.
- Restart the backend after changing `.env`.

### LAN verification (local simulation)
You can simulate a LAN browser Origin from your machine:

```bash
curl -s -o /dev/null -w "HTTP %{http_code}\n" \
  -H "Origin: http://192.168.1.42:3000" \
  http://localhost:3001/api/health
```

Expected: `HTTP 200` if allowed; `HTTP 500` if blocked.

## 📝 Code Style

```bash
# Lint all code
npm run lint

# Fix linting issues
npm run lint:fix
```

## 📚 Documentation

- [Deployment Guide](docs/DEPLOYMENT.md)
- [Game Design](docs/GAME_DESIGN.md)
- [Authentication and admin area](docs/AUTH.md)
- [Database](docs/DATABASE.md)
- [Game credits rule](docs/CREDITI_DI_GIOCO.md)
- [Register of the processing of personal data](docs/REGISTRO_TRATTAMENTI.md)
- [Requests of the users and of the authorities](docs/RICHIESTE_UTENTI.md)
- [Test suite](TEST_SUITE.md)
- [Contributing](CONTRIBUTING.md)

## 📄 License

**Proprietary-Use License – Personal & Educational Only**

Copyright (c) 2026 Gregorio La Gamba

This software is provided under a license that allows **personal, educational, or non-commercial use only**.  
You may:
- Use the Software on your own devices.
- Study, explore, or experiment with the Software.
- Fork or modify the Software for **personal or educational purposes only**.

You may **not**:
- Use the Software for commercial purposes, including selling or integrating
  it into a product or service that generates revenue.
- Redistribute, publish, or sublicense the Software without prior written
  permission from the copyright holder.
- Remove or alter the copyright notice or any other notices contained in the Software.

See [LICENSE](LICENSE) for full terms.
