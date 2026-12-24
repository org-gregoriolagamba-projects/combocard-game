# COMBOCARD - Game Design Document

## 🎮 Game Overview

ComboCard is a multiplayer Italian card game where players compete to complete card collections and obtain prizes from a shared pot (in the app it is called **Crediti in palio**: the credits are play money, see [CREDITI_DI_GIOCO.md](CREDITI_DI_GIOCO.md)).
Key gameplay features include private games, configurable max players with auto-start, Jolly conversion, drawing by turns, draw cooldown, sounds, and end-of-game prize splitting. Each player can also see their history of movements and personal statistics.

## 🃏 Italian Deck

The game uses a 40-card Italian deck with:

### Illustrations
The cards and the suit symbols of the game are those of a historical Neapolitan deck printed in Naples in 1875 by Luigi Pignalosa, from the collection of the British Museum. The last drawn card is shown as the whole card (`frontend/public/carte/`, 40 files named `<seme>-<valore>.webp`), and the player's grid uses the suit cut from a numbered card (`frontend/public/semi/`). Sources, processing and the note on rights are in `frontend/public/carte/CREDITI.md`. The emoji below are only the fallback if an image cannot be loaded.

### Suits (Semi)
| Suit | Italian | Emoji | Color |
|------|---------|-------|-------|
| Spade | Spade | ⚔️ | Gray |
| Coppe | Cups | 🏆 | Red |
| Denari | Coins | 💰 | Yellow |
| Bastoni | Clubs | 🪵 | Brown |

### Values (Valori)
| Value | Number | Points |
|-------|--------|--------|
| Asso | 1 | High |
| Due | 2 | - |
| Tre | 3 | - |
| Quattro | 4 | - |
| Cinque | 5 | - |
| Sei | 6 | - |
| Sette | 7 | - |
| Fante | 8 | - |
| Cavallo | 9 | - |
| Re | 10 | High |

## 🏆 Collections

Players can claim the following collections:

| Collection | Requirements | Prize | Description |
|------------|--------------|-------|-------------|
| **Tris** | 3 same value | 10% of the pot | Three of a kind (a row of the sheet) |
| **Sequenza** | 4 consecutive values, any suits | 15% of the pot | No wrap from Re to Asso |
| **Scopa** | 5 same suit | 20% of the pot | Flush (a column of the sheet) |
| **Napola** | 3 of one value + 2 of another | 25% of the pot | Full house |
| **Combocard Reale** | 4 consecutive values, same suit | 30% of the pot | Royal flush: **ends the game** |

The shares are the defaults of `config/index.js` and can be changed with `PRIZE_TRIS`, `PRIZE_SEQUENZA`, `PRIZE_SCOPA`, `PRIZE_NAPOLA` and `PRIZE_COMBOCARD_REALE`. The pot is the sum of the entry credits paid when the game starts.

A collection is won once per game, by the first player (or players) who complete it on a draw. If several complete it on the same draw, the prize is divided equally between them. The server awards it by itself right after every draw and every jolly.

## 🃏 Jolly System

Each player has one Jolly per game. It is not a card on the sheet: it is an action.

- The player chooses a collection and then **one card of the sheet that is not covered yet**.
- The Jolly turns that card into the card that completes the collection, and covers it at once. The collection is then won automatically.
- It works only when the collection is **exactly one card away**:

| Collection | What the Jolly does to the chosen card | When it can work |
|------------|----------------------------------------|------------------|
| Tris | changes the value, keeps the suit | two covered cards of one value |
| Sequenza | changes the value, keeps the suit | three of four consecutive values covered |
| Napola | changes the value, keeps the suit | two pairs (one becomes a tris), or a tris and a single (the single becomes a pair) |
| Scopa | changes the suit, keeps the value | four covered cards of one suit |

- **The Jolly never ends a game.** It cannot be used for the Combocard Reale (`400`, both when declared with `/jolly/start` and when used with `/jolly`), and it is refused (`400`) for another collection when the card it would become completes the Combocard Reale too, for example a Sequenza whose new card also closes four consecutive values of one suit. The server checks it on a copy of the sheet before changing anything (`conversioneChiudeLaPartita` in `backend/src/services/jolly.service.js`); a refused Jolly is not spent. The screen mirrors it: no Jolly button on the Combocard Reale ("Qui il Jolly non vale: chiude la partita."), and the cards that would close the game are not lit.
- The chosen card can never become a card that is already in the sheet.
- A collection that has already been won cannot be aimed at.
- The screen works this out in the browser (`frontend/src/utils/jolly.utils.js`, a mirror of `backend/src/services/jolly.service.js`) to offer the Jolly only where it can work, to enable only the cards it can turn, and to say which card becomes which before the player confirms. The server stays the judge.
- After use, the card shows "USATO".

### Draws pause while the Jolly is chosen

Choosing the card takes time, and a card drawn meanwhile could change what the Jolly can do. So the draws wait.

- Tapping "Jolly" on a collection **declares** it (`POST /api/games/:gameId/jolly/start`): the server stops the draws for everybody, the creator included, for **at most 30 seconds**. A draw during the pause is refused with a 409.
- The pause ends when the player **uses** the Jolly, **gives it up** ("Annulla", `POST /api/games/:gameId/jolly/cancel`), **leaves** the game, or the **time runs out**. If the player's screen goes away the time simply runs out: nobody can hold the game still.
- One player at a time. Another player who tries to declare meanwhile is refused, and each player can declare **at most 3 times per game**, so a pause cannot be renewed forever.
- **What the screens show.** Everybody sees "Bruno sta scegliendo il Jolly" with the seconds left; the creator's draw button reads "Estrazione in pausa" and waits; nobody else can start a Jolly from the strip "A un passo" meanwhile. The player who chooses sees "Le estrazioni sono ferme: hai ancora N s per scegliere". When the time runs out the screen closes the mode and tells the player, who may declare again.
- **Reloading the page** during the player's own pause brings the mode back, with the time that is left.
- The pause is not saved with the game: a restart of the server never leaves a game paused. Events: `jollyInCorso` (a player declared), `jollyAnnullato` (the pause ended without the Jolly being used), `jollyUsato` (it was used).
- For compatibility the server still accepts a Jolly that was never declared, when nobody else is choosing.

## 🎲 Drawing by turns

The creator chooses who draws when creating the game (`estrazione` in `POST /api/games`): `"tutti"` (every player in turn; the screen proposes it) or `"creatore"` (only the creator, the classic mode; it is what a request without the field gets, so existing clients keep working).

- **The round.** The server shuffles the players and gives each one a turn before anyone has a second one, then shuffles again; the last of a round does not open the next. The creator has no privilege. A player who has a red card is skipped; so is one who is not connected when their turn comes (a phone in standby), but **the turn is owed to them**: the server remembers it (`saltatiEstrattori`, kept on the server) and the first draw after they are back is theirs, once however many times they were skipped, so nobody who is in the game and comes back stays without a turn; whoever is still away stops nobody; a player who leaves or gets the red card is not owed; if nobody at all is connected the server cannot tell who is away and skips nobody. If the player on turn leaves, the turn goes to another one.
- **The rhythm.** Who creates the game chooses how fast it goes (`ritmo` in `POST /api/games`, validated: `tranquillo`, `normale`, `veloce`; the form proposes **Normale**, and a request or a game saved without it is Normale). The game keeps its own wait and limit of the turn in `settings` (`drawCooldownSeconds`, `drawTurnSeconds`), with the rhythm by name in `ritmo`:

  | | Tranquillo | Normale | Veloce |
  |---|---|---|---|
  | Wait between the cards | 15 s | the one of the admin (8 s by default) | 5 s |
  | Limit of the turn | 120 s | `DRAW_TURN_SECONDS` (60) | 45 s |
  | Cards | **none**: when the time runs out the card comes out by itself and nothing else happens | yellow, then red | yellow, then red |

  `GET /api/settings` also says the three rhythms with the numbers of the moment (`ritmi`), so the form does not copy them; the view of a game carries `ritmo` and `cartellini` (whether it gives cards), the list of the hall carries `ritmo` (a small tag for the games that are not Normale), the lobby says it, and the rematch plays at the same rhythm. With only the creator drawing (`creatore`) the rhythm is only the wait.
- **The wait.** The server keeps the wait between draws (8 seconds by default, `drawCooldownSeconds` of the game settings): drawing too soon is a 429 with the seconds left (`retryAfter`, and the `Retry-After` header), drawing out of turn a 403. The classic mode keeps the same wait on the server (`game.attesaFino`); the pause of the Jolly does not make it shorter or longer.
- **The time limit.** The player on turn has the limit of the rhythm of the game (`DRAW_TURN_SECONDS`, 60 by default, in Normale). Everybody sees who draws and a countdown. When it runs out the card is **drawn by itself** and the player gets a **yellow card**; the second time a **red card**, and he no longer draws until the end of the game (he goes on playing). If nobody can draw any more, the server draws by itself after the wait.
- **The warning.** In the last five seconds of a turn everybody hears a beep for each second (5, 4, 3, 2, 1) and a siren at 0:00, when the server draws the card (`useSegnaliTurno`). They follow the sound rules (the game's choice, the player's mute) and go with the countdown on the screen; nothing sounds while the turn is stopped, and a screen opened on a turn that is already over stays quiet.
- **The jolly.** The time limit stops while a player chooses the card for the jolly and goes on from where it stopped (also if the choice runs out of time).
- **State.** `game.turno` (`playerId`, `attesaFino`, `scadenza`, `sospesoDa`), the round (`codaEstrattori`, `saltatiEstrattori`, `ultimoEstrattore`, kept on the server) and, for each player, `ammonizioni` and `espulso` (public: the others see who is warned) are saved with the game. The timers are not: at startup `riarmaTurni` arms them again for the games in progress.
- **What the clients get.** `GET /api/games/:id` carries `turno` with the times in milliseconds *left* (`attesaIn`, `scadenzaIn`, `sospeso`), so a clock that is off cannot show an absurd time. Events: `turnoEstrazione` (a new turn) and `ammonizione` (`playerId`, `colore` `gialla` or `rossa`, `ammonizioni`).
- **Fairness.** The card is always the one the server draws from the shuffled deck: whoever draws only asks for it and cannot influence which one comes out.

## ⚙️ Game settings

Six parameters of the game are not constants of the code: an admin changes them (`PATCH /api/admin/settings`, with a reason, see [AUTH.md](AUTH.md)) and they are stored in the `game_settings` table ([DATABASE.md](DATABASE.md)).

| Key | Default | Allowed |
|---|---|---|
| `minPlayers` | 2 | 2–10 |
| `maxPlayers` | 10 | 2–20, never below `minPlayers` |
| `requiredCredits` | 100 | 1–10,000 |
| `jollyHoldSeconds` | 30 | 10–120 |
| `jollyMaxDeclarations` | 3 | 1–10 |
| `drawCooldownSeconds` | 8 | 3–30 |

- **A value outside its interval is refused** (`400`), never corrected. The intervals are in `backend/src/config/gameSettings.js`; the database repeats them in `CHECK` constraints.
- **A game keeps the settings it was created with.** `game.settings` is a copy taken at the creation and saved with the game: a change reaches the games created afterwards, never the ones waiting or in progress. A game saved before the settings existed uses the values of today.
- **The creator's choices stay inside the settings.** The fee of a game is from 1 to 10,000 (without it, the current `requiredCredits`) and its maximum of players is from the current `minPlayers` to the current `maxPlayers`; a fee of 0 is a `400`.
- **Where the server reads them.** `gameState.settings` is loaded at startup and changed only after the store has written the change. Every logged-in user reads them from `GET /api/settings`, with the limits and the defaults.
- **The app reads them, it does not repeat them.** After the login, and every time the hall or the new game form opens, the app reads `GET /api/settings` (the `settings` slice): the form takes the interval of the players and the limits of the fee from there (the old minimum of 10 credits is gone: the server accepts from 1), and the rules do not repeat them: **no value that can change in time is written in the rules** (players, seconds of wait or of choice, shares of the prize), the screens show the ones of the game. A game is played by its own copy (`game.settings`, which the view of the game always carries): the wait after a draw, the time to choose the Jolly and the players needed to start come from it. If the settings cannot be read the screens say so and offer "Riprova": no number is invented.
- **The admin changes them from the admin screen.** The "Parametri" tab of the Amministrazione screen is one form with the six parameters (the current value, the interval and the default of each, a "Ripristina" for each field) and one reason, which is required and goes in the audit log. It sends only the values that changed; the minimum and the maximum of the players can be changed together. A notice says that a change is for the games created after it. If the server refuses, the fields stay as written and the saved values do not change. Every change is a sentence in the "Registro" tab.
- **The admin screens follow what changes.** The users list and the notices tab read again by themselves every 10 seconds while the page is in front and the network is up (`useRilettura`), and at once when the page comes back or the network returns; a failed reading is silent and an answer that arrives after the search or the page changed is dropped. What the admin is writing is never touched. The announcement carries `stato` (`nessuno`, `programmato`, `in_corso`, `scaduto`) and `inCorso` (the players see it now), because the stored `active` flag does not follow its window. The form of the Avvisi tab follows `stato`: with an announcement in progress or scheduled it shows it, read-only, with Pubblica off and Ritira on; with none, withdrawn or expired the field is empty and free, Pubblica on and Ritira off, and the change is seen without a reload.
- **A draw that comes too soon** is answered with `429` and `retryAfter`: the screen starts the wait again from those seconds, so it stays aligned with the server even after a pause of the Jolly.
- **Without a database** the settings start from the defaults (the wait from `DRAW_COOLDOWN_SECONDS`, if it is inside its interval) and are lost at restart.

## 🔊 Sounds

- The creator chooses when creating the game (`soundsEnabled` in `POST /api/games`, a boolean; without it the game has sounds). The choice is saved with the game and every player reads it in `GET /api/games/:gameId`. A game made before the field existed has sounds.
- Sounds are short tones made in the browser with the Web Audio API (`frontend/src/services/soundService.js`): no file to load, no licence. They play on: a card drawn (a tone for each suit), a card drawn that is in the player's sheet (a second chime), a collection won (a fanfare for the player, a soft tone for the others), the Jolly declared and used, and the end of the game (the Combocard Reale has the sound of the end only).
- Every player can turn the sounds off **for themselves** with the button under the sheet (on the row of the legend); the choice stays in the browser (`combocard.audio-muto`). A game created without sounds has no button.
- Browsers keep audio locked until the page is touched: the first tap or key unlocks it.
- Sound never carries information alone: every sound goes with something that is also seen on the screen.

## 🧾 The sheet (cartella)

**At the top of the game (small phones).** Under the header (53 px) the strip **"A un passo"** (`AUnPasso`) says what is near without scrolling down to the collections: a pill for each collection nobody has obtained that is **one card away** ("ne manca 1") or that **only the Jolly can complete** ("col Jolly"), gold-edged; where the Jolly can work the pill is its button (44 px, "Jolly per TRIS"). Under it, "Ti servono: Cinque di Spade · Sette di Denari" names the cards of the sheet that would complete a collection (two at most, then "e altre N"), and the same cards have a **gold ring** on the sheet (named for screen readers: "Cinque di Spade, ti serve per Tris"; not while the card for the Jolly is chosen). The calculation (`utils/servono.utils.js`) asks, for every uncovered card, whether covering it would complete a collection, with the same check that lights the places of a won collection, so it is right for all five, including the sequenza and the combocard reale (where more than one card can serve). The far collections are not in the strip: they are in the panel of the collections. Nothing is shown at the end of the game. The header also has the **pile of the deck** (one layer for every ten cards left, with the number on it; the words "carte rimaste" stay for screen readers) and the card drawn lying a little tilted. The credits (pot and the player's) are drawn as a **pile of lentils** as high as the amount, in the header and in the Hall. The seals on the sheet are **beans**, each tilted a little differently according to its place. Measured on a phone of 360×640: the header went from 76 to 53 px (and stays 53 px with the pile and a drawn card, from 320 to 390 px wide); seven rows of the sheet are in view with the strip (as without it).

The server gives each player 25 different cards in a 5x5 array. **The position in that array never matters:** every collection looks only at the values and suits of the covered cards.

**Sheets that differ where it matters.** Players who hold the same cards complete the same collection on the same draw and split the prize, and with 25 cards out of 40 two sheets share at least 10 cards (about 15.6 on average if they are only random). When a game **starts** (the creator starts it, or a full game starts by itself: `diversificaCartelle`, `utils/card.utils.js`) the sheets that the players got when they joined are **replaced**: the players are taken in a **random order**, the first one has a plain valid sheet, and each of the others the **least similar** to the ones already given among 30 valid random sheets. "Similar" is not just the cards in common but the ones that **matter** (`importanzaCarte`): each card weighs how many structures of the collections it takes part in (a value with three cards or a pair, a suit with five, a run of four values, a run of four in one suit), and a card in common counts the smaller of its two weights (`somiglianzaCartelle`). Every candidate is a valid random sheet (all the collections are possible), so the odds stay random. The lobby does not show the sheet before the start ("Quando parte, la cartella ti arriva da sola"), so nobody sees it change.
- **What it gives** (1000 simulated games for each case, with the real rules, `backend/scripts/simula-cartelle.mjs`): the collections completed by more than one player on the same draw go from 14.1% to **6.3%** with 2 players, from 24.9% to about 15% with 3, from 30.2% to **24.0%** with 4 and from 44.0% to **39.6%** with 6. The effect is large with few players and small with many: with six players somebody always shares what matters.
- **Fairness.** Giving the sheets in the order of joining favoured who joined first (with 4 players the first took 26.9% of the collections and the last 23.1%, against 25% each): that is why the order is **random** and the sheets are given at the start, not when a player joins. The simulation script prints the share by position (`VITT=1`) to check it again.
- 30 candidates for each player cost about 15 ms a sheet, at the start of the game; 100 would give a little more (4.7% instead of 6.3% with two players) for three times the time.

The screen therefore lays the sheet out like a tombola sheet: the deck as a table of ten rows (values, Asso to Re) and four columns (suits: Denari, Coppe, Spade, Bastoni). The player's 25 cards are printed in their place, each as a small print of the real card with the number of its row (so a place is read on its own, without looking back at the row label), the other 15 places stay empty, and a dot marks a card that has been drawn but is not in the sheet. On this table a tris is a row, a sequenza is neighbouring rows, a scopa is a column, a napola is three places in a row and two in another, and a combocard reale is neighbouring rows of one column. A drawn card is covered with a bean (`frontend/src/utils/mazzo.utils.js`). The sheet itself carries **no counts**: how near the player is to each collection is said by the strip "A un passo" at the top of the game and by the collections panel (`calcolaProgresso`), and the panel has no Jolly buttons (the Jolly starts only from the strip). **Only the combinations that are completely on the sheet count**: the count of a collection is the best, among the combinations whose cards are all on the sheet (covered or not), of the cards already covered, so three cards in sequence of one suit are 0 of 4 when neither the card below nor the card above is on the sheet (a tris needs three cards of the value on the sheet, a scopa five of the suit, a napola a value with three and another with two). The jolly is not part of the count: it is offered apart.

## 🎲 Game Flow

### 1. Registration
- Player enters their name, **e-mail** and password and ticks two boxes: "Ho letto l'informativa sulla privacy e accetto i termini d'uso" (with the links to the two texts, which are public) and "Dichiaro di avere almeno 18 anni". Nothing is sent without them. The acceptance is saved with the date and the version of the texts.
- A code of 6 digits is sent to the e-mail. The player **can play before verifying it**: a notice in the hall asks to verify the address (and to add one, for the accounts that had none); it has a "×" and, closed, stays closed for the session of the tab, for that player. Without a verified address the password cannot be recovered by the player. The button of the notice ("Verifica e-mail") sends a code when its window opens (if one left less than a minute ago, the window says that it is still good and asks to wait for another); the window after the registration or after "Cambia e-mail" does not send a second one.
- **Every password field has an eye** that shows what is written (login, registration, recovery, change of password, change of e-mail, deletion of the account): a button of its own, 44 px wide, named "Mostra la password" with `aria-pressed`; the field is hidden again when the form is sent and when the screen goes away.
- **"Password dimenticata?"** in the login: a code is sent to the verified e-mail and the player chooses a new password with it (see [AUTH.md](AUTH.md)).
- Starts with 0 credits (credits are taken with **Prendi crediti** (play money))
- A player who is already registered (an account older than the texts, or with an old version) sees "Prima di continuare" at the next access, before the rules, and accepts there. Until then the server refuses to create a game, join one or take credits.
- The rules can be read again at any time: the button **Le regole** in the hall and in the lobby opens them in a dialog (the same text, nothing to accept), and inside a game they are under **Come si gioca**.

### 1b. The rules
- The first time a player uses the game, a screen shows the essential of the rules in six short points ("Prima di giocare: le regole"), with the whole rules closed under "Leggi tutte le regole". The player ticks "Ho letto l'essenziale delle regole" (nothing has to be scrolled) and continues. The date is saved with the player (`players.rules_accepted_at`) and the question is not asked again. Existing accounts confirm at their next access.
- **A game does not start until every player in it has confirmed.** The creator cannot start it (409), a full game waits instead of starting by itself, and the lobby tells everyone who the game is waiting for ("In attesa che Bruno confermi di aver letto le regole"). When the last player confirms, a full game starts by itself.

### 2. Hall (Game List)
- View available public games waiting for players
- Create a new game (choose required credits, max players, public/private, who draws the cards and whether the sounds are on)
- Join a public game or use a **private code** to join a private game. The code is a **short code** such as `AB-123-CD` (two letters, three digits, two letters: 26 x 26 x 1000 x 26 x 26 = 456 million), born with the game, made with a secure source (`crypto.randomInt`) and different from the one of every game that exists (`backend/src/utils/gameCode.js`); the id of the game stays the UUID, inside. **It is a way in that can be guessed in theory**, not a secret: the route `POST /api/games/join-by-code` counts the failed attempts and refuses after ten in 15 minutes for each player and for each address (`joinCodeLimiters`), every wrong code is the same answer ("Partita non trovata"), and the code is never in the list of the public games nor in the answers to who is not in the game. **The field of the code is not rewritten while it is typed** (a phone keyboard that is composing loses characters if the page changes the text under it, as it did at the 3rd-4th character, where the first hyphen went in): the capitals are a style, and the format `AB-123-CD` is given when the player leaves the field, pastes or confirms. The lobby shows it big, with "Copia codice" and **"Condividi"** (the sheet of the phone with the text "Entra nella mia partita su ComboCard: AB-123-CD" and a link `/?codice=AB-123-CD`; where the phone cannot share, the invitation is copied). The field to join formats the code while it is typed or pasted (capitals, hyphens: `ab123cd` is `AB-123-CD`), and opening the link of an invitation puts the code in the field after the login. A game that was waiting when the codes arrived gets one at the start of the server, and the id of before is still accepted. The deck and the grids are shuffled with `crypto.randomInt`, never `Math.random`. A player is in **one game at a time** (the entry fee is checked when joining and charged at the start, so with two games the same credits would be promised twice): joining or creating a game while in another one, still waiting or in progress, is refused until the player leaves it or it finishes. A game accepts new players **only while it is waiting**: once it has started, the entry fees are charged and the prizes fixed, so nobody can join late (and a player who leaves a game in progress cannot come back). Someone already in the game who repeats the request gets the same answer, so a retry after the automatic start is harmless. The entry fee is charged only if every player still has it: otherwise the start is refused (the creator is told) or, for a full game that starts by itself, postponed, and nobody is charged. A balance never goes below zero
- Take credits with **Prendi crediti** (preset cuts + reset, at most 10,000 at a time)
- **One main action.** The only gold button of the Hall is **Crea Nuova Partita**; "Prendi crediti", "Unisciti" in the rows and the notice of the e-mail are quiet. The links of every day (history, rules, and the way into the administration for an admin) are in view; **"Il tuo account"** is closed until it is opened and holds what is rare or cannot be undone: change or add the e-mail and, last and apart, delete the account. **Logging out** is the door icon at the right of the title "Hall", above the credits (the same door as the exit from a game); it asks first ("Uscire dall'account?": the password is needed to come back, the credits stay on the account), so a stray tap does not lock out a player who does not remember it.

#### The tutorial
A lesson on **the real screen of the game**, to understand the first games. It is a full-screen dialog (`components/tutorial/Tutorial.jsx`) that shows `GameScreen` (the same components the player will find, in `demo` mode) with a **real sheet of 25 cards** and a game made on the spot with no server (`utils/tutorial.utils.js`): ten steps in which a card is drawn and covered with a seal, the time of the turn is shown on the bar of the screen, the strip "A un passo" and the ring show the card that is missing, the collection is obtained by itself, the Jolly is used on a card, and the credits are explained (lentils, play money). The sheet was chosen so that every step is true on the real screen: the tests work out the strip, the rings and the Jolly with the same functions the screen uses. A small bubble says what to look at, sits **beside** what it explains (under or over it on a phone, at its side on a desktop, with an arrow, and never over it when there is room) and lights up that part of the screen (the rest is dimmed); on a wide screen a step that explains more than one thing numbers the parts on the screen and in the bubble; the screen under it is inert, has no scene of the drawn card and no small movements (a new seal, the card that is drawn, the credits that count), so nothing covers the sheet and going back replays nothing, and nothing is written to the real game or sent to the server (the lesson has its own store, `store/demoStore.js`). Four steps have **"Dettagli"**, which opens longer explanations in the same bubble (closed again at every step): the signals of the last five seconds, the yellow and the red card and the rhythms (Tranquillo, Normale, Veloce); what declaring the Jolly does (the draws stop for everybody, the others see who is choosing, at most three declarations); the whole choice of the Jolly (the lit cards, "Usa Jolly" and "Cambia carta", how the card changes in each collection, "Annulla", the limits); how the game ends, what leaving costs and the pause of the creator. The times of the texts are the ones of the practice game (`TURNO_SECONDI`, `ATTESA_SECONDI`, `JOLLY_SECONDI`, `JOLLY_DICHIARAZIONI` in `utils/tutorial.utils.js`), so what is said is what the clock of the screen shows. "Indietro" brings the screen back too (each step is a pure function of the one before); "Salta il tutorial", the key Esc and "Inizia a giocare" end it.
- **When.** By itself at the **first access in the hall** of a player who has not seen it, **also for the players registered before it existed**: the server remembers it for the account (`players.tutorial_seen_at`, empty for everybody at first; `POST /api/players/:playerId/tutorial-seen`, saved once, finished or skipped), so the same account on another phone does not see it again. A server that does not say (`tutorialVistoIl` missing) never shows it by itself. If the server cannot be told, nothing is said and it is offered again at the next access.
- **Again.** The button "Tutorial" among the links of the hall opens it whenever one wants; it does not change what the server remembers.

#### Inviting friends to download the app
The hall has, among its links, **"Invita gli amici a scaricare l'app"** (`utils/condividi.utils.js`, the same helper as the "Condividi" of the lobby). The phone gets its own sheet of sharing with a short text (`testoInvitoApp`: download ComboCard, open the link, add it to the Home screen; the credits are play money) and the link of the invitation (`linkApp`: the **home page** of the site, with nothing added); where there is no sheet, the text and the link are copied and a notice says so; closing the sheet is not an error. It is the same for everybody: no name of the player, no tracking, and no prize or bonus for who invites or who arrives (the credits have no real value). ComboCard is an installable app (PWA), not a store listing. For who is already in the hall, a link **"Installa"** among its links opens "Info e contatti", where the button (Android) or the steps of Safari (iOS) install it; it is there only where there is something to install (not in a browser that cannot, and not when the app is already open as an app). The sheet of the phone (`navigator.share`) needs a secure page (https): on plain http, as on the local network, the text and the link are copied instead.

### 3. Lobby (Pre-game)
- Wait for other players (from `minPlayers` to `maxPlayers` per game, 2 to 10 by default: see "Game settings")
- Creator can start game when ready
- **Auto-start** triggers when the max player limit is reached

### 4. Game
- Each player gets a sheet of 25 random, different cards (a 5x5 grid on the server, shown as a tombola sheet, see above)
- One shared deck is drawn from by the creator or, if the creator chose so, by every player in turn (see "Drawing by turns")
- When a card is drawn, all players who have it in their grid get it "covered"
- **Draw cooldown**: 8 seconds between draws by default (see "Game settings")
- Players race to complete collections

### Real-time Multiplayer (Functional Notes)
- Game state is synchronized in real time via WebSockets (Socket.IO).
- If players are on the same LAN and open the game via an IP address (e.g. `http://192.168.1.42:3000`),
  the backend must allow that origin in its CORS configuration; otherwise, the UI may load but live updates
  (draws, covers, token changes) may not propagate correctly.
- **Leaving a finished game** ("Torna alla hall" at the end) takes the player out of the game, not out of its record: a finished game keeps all its players with the collections they won, because the personal statistics read them from it. A game still waiting or in progress removes the player who leaves.
- **The last player left.** When the others leave a game in progress and only one player is left, the game ends at once and that player wins all the prizes that nobody had won until the second to last left (`finishGame` shares the prizes not won among the players of the game, and there is one): the credits are settled, the movement is saved with the game, the draws and the choice of a Jolly stop, and the clients get `gameFinished` with `motivo: "abbandono"` after `premiRimanentiDivisi`. The prizes already won stay with who won them; the one who left loses the entry fee and keeps what they had won. A game still waiting is not ended by one leaving. The dialog of the exit says it when two players are left. Leaving is the only way out of a game in progress (the red card stops the draws of a player, not the game).
- **Who leaves a game in progress stays in its record.** The player is out of the game (`players`), but the saved game keeps `usciti`: `{ id, name, collezioni, uscitoIl }`, with the collections already won. The statistics (games with a collection, collections per type) read `players` and `usciti`, one game counts once; the movements say "Partita di <creatore>" from `createdBy` (the creator may have left); an account deletion anonymizes the name in `usciti` too; the clients do not get `usciti` (`gameViewFor`). The credits are as before: the entry fee is lost and the prizes won until then are kept (settled at the exit as `game_payout`). The recovery script (`db:recover-collections`) treats the ones in `usciti` as already in the record. The dialog of the exit says that the collections already obtained stay in the statistics.
- **Leaving a game in progress** asks first, in the dialog "Uscire dalla partita?", and says the numbers: the **entry fee of the game is lost** (it was charged at the start: "perdi i 100 crediti che hai pagato per partecipare") and the player cannot come back; the balance that the player has is kept ("I tuoi 400 crediti restano tuoi: vengono salvati", or "Non ti restano crediti da salvare"). Leaving a game that has not started costs nothing, and the lobby says so.


### The state of the connection

The real-time connection never gives up by itself, and the player is told in which state it is (`socketService`, `uiSlice.connessione`):

- **`ok`:** nothing is shown.
- **`riprovo`:** the connection was lost and it tries again, with a wait that grows from 1 to 10 seconds and no end to the attempts. After **two seconds** (a lapse of a moment is not worth a banner) a band at the top says "Connessione persa, riprovo… (tentativo N)". The band is **sticky** (it stays in view while the page scrolls, above the sticky header of the game) and writes its height in the CSS variable `--banda-h`, so the header of the game sticks under it, not behind it; when the connection is back the variable goes away. If the server closes the connection, the client connects again by hand.
- **The token that expired (a phone that was asleep):** the server refuses the connection ("Unauthorized") and the client renews the token and connects again. If the renewal **fails** (a weak network, a server that is restarting) it does not stay dead: the state is `riprovo` with the number of the attempt and the renewal is tried again after 1, 2, 4, 8 seconds, then every 10, with no end; it stops when the connection is back, when the player logs out or asks **Ricollegati**, and when the session is over (no token: the player goes to the login).
- **`persa`:** after **30 seconds** without a connection the band says "Non riesco a ricollegarmi: controlla la rete." and offers **Ricollegati** (a clean socket at once); the attempts go on.
- **Back online:** the band goes away, the game is **read again** (for the cards drawn while the player was offline) and, if the band had shown, "Sei di nuovo connesso" is told.
- **The app comes back in front** (a phone that was locked, another app that was in front, the network that comes back, a page that comes back from the cache of the browser): a socket that is down **connects again at once**, without waiting for the next attempt of the wait; one that is up reads the game and the notices again, because events may have been missed while the phone slept. A lapse shorter than five seconds is not a return, and the signals of one return count once (`useRitornoInPrimoPiano`, `socketService.assicuraConnessione`).
- **A connection that is dead without saying so.** A phone whose Wi-Fi sleeps, or that the system holds back (a battery saver), may keep a connection that no longer carries anything: the server sends and nothing arrives, and the player sees the cards late (a Redmi 13C on the home Wi-Fi saw them three or four draws late). Two measures: the server pings every **10 seconds** and waits **8** (`config/socket.js`; the Socket.IO defaults are 25 and 20: up to 45 seconds, about five draws), so a dead connection is found in at most 18 seconds and the client connects again by itself; and while a game is **in progress** and the page is **in front**, the client reads the game again **every 10 seconds** (`useSocket`), so what is seen is never older than that, whatever the socket does (about one request every ten seconds for each player).
- **The app finds the delay by itself, and the player only presses "Segnala"** (`services/diagnostica.js`, `components/game/SegnalazioneRitardo.jsx`). The delay is the one of the checks above: at every re-read of the game (every 10 seconds) the cards drawn that the server says are compared with the ones the screen knew, and the cards that the server has beyond them must have been **announced by an event** (`cardDrawn`, remembered by game and card): after two and a half seconds a card that no event announced is a card that is late. The check is by **card, not by moment**: an event that came while the game was being read again, or just before, has announced its card all the same (a first version looked only at the events that came after the answer, and took the draws that happened during the re-read for delays: in the first seven reports, all with a healthy connection, it was always "1 delay with 1 card missing", and several players of one game reported at the same instant). A delay shorter than the ten seconds between two re-reads can go unseen. A strip under the header of the game screen says it, says **what goes if the player presses** (the user name and the technical data of the device) and has **"Segnala"** and **"Non ora"**; it is shown only where the server has an address for the reports (`segnalazioni` in `GET /api/status`) and not again for half an hour once the player has seen it. "Segnala" measures on the device and sends the text to `POST /api/support/report` (`requireAuth`, the player is the one of the token; the body is only the text, at most 4000 characters; three reports an hour for each player). The text has: the version, the browser, the screen, memory and processor and the network the browser reports; the transport of the socket (websocket or polling), the attempts to connect again, the last reason of closing and **the longest wait between two pings of the server**; the time the server takes to answer (`GET /api/status`, three times); **how many cards drawn arrived less than two seconds after the previous one** and the longest wait between two; the time from an event to the screen drawn (events that arrive with the page in the background are counted apart); and the delays the app found, with the cards missing the last time.
- **What the server does with it** (`controllers/support.controller.js`, `services/support.service.js`): it writes a plain-text e-mail with a **fixed subject** to the address `SUPPORT_EMAIL` (one address; with none the reports are off and the route answers `503`), with the name of the player and the game from its own state, the time, and the text of the app with the control characters taken out (nothing of what the app sends goes in the subject or can add a header). A mail that does not leave is "try again later", and neither the answer nor the log carries the address. If the sending fails the strip says so and the player can press again: there is nothing to copy by hand.
- **Privacy.** The report is an explicit choice of the player, but it is a processing of its own: it is in the privacy notice and in `docs/REGISTRO_TRATTAMENTI.md` (the e-mail passes from Resend and ends in the mailbox of the support).
- **In a game while offline:** the countdown of the turn stops on its last value, dim, with "ultimo dato", and the beeps are silent; "Estrai Carta", the Jolly and its confirmation are off, with "Sei offline: aspetta di ricollegarti". No action is queued: when the connection is back the turn may have passed.

### 4a. The pause of the creator
The creator can stop the game (to explain the rules in the first games) and take it up again: `POST /api/games/:gameId/pause` and `POST /api/games/:gameId/resume` (no body; `403` for anybody else, `400` if the game is not in progress, `409` if it is already paused, not paused, or a player is choosing the Jolly). The creator is the first of `players`, as for starting and for drawing in the classic mode.
- **What stands still.** No card comes out (`409` to a draw, by turns or in the classic mode), the time of the turn stops (the turn is suspended: no timer, no yellow card, `turnoEstrazione` with `sospeso: true`) and the wait between two cards is kept: when the game is taken up each of them has the time it had left. The Jolly is not declared nor used (`409`). A player who leaves during the pause is replaced on turn as usual, and the new turn is suspended too.
- **No limit of time, but nobody is kept waiting for ever.** The pause ends when the creator takes it up, when he **leaves the game** (at once) or when he has **not been connected for five minutes** (the server looks every 15 seconds). A creator who locks the phone for a minute keeps it.
- **Saved with the game** (`game.pausa`: `{ da, di, assenteDal }`) and kept across a restart: the turn stays suspended, no timer is armed and the absence of the creator is watched again (`riarmaPause`). The view carries `pausa: { da, di }` or `null`, never the absence.
- **What the screens show.** Everybody reads a box "Partita in pausa" (`data-testid="partita-in-pausa"`) under the header, with who stopped it and what stands still. The creator has a square button with the pause icon (52 px, "Metti in pausa la partita") on the left of the main action of the bar, off while a Jolly is being chosen or without a connection; while it lasts he has the gold button "Riprendi la partita" in place of the draw button. The others see the draw button off ("Estrazione in pausa"), the count of the turn stopped, and the Jolly in the strip as not available. In the classic mode the client does not count the wait down during the pause. The server errors are translated (`utils/errors.utils.js`).
- **Sounds.** The pause and the resume each have **a sound** that everybody hears, the creator who pressed too (it confirms the click): `pausa` (three soft notes that go down) when the pause begins, `ripresa` (three that go up) when the game goes on, whoever ended it (the creator, his exit, five minutes of absence). They follow the rules of the sounds (the game's choice and the player's mute, in `soundService`) and go with the box "Partita in pausa" and the toast, never alone. A screen opened on a game that is already paused stays quiet: only the events of the moment sound.
- **Events** to the room of the game: `partitaInPausa` (`{ gameId, di, nome }`) and `partitaRiprende` (`{ gameId, motivo }`, with `motivo` one of `creatore`, `uscito`, `assente`).

### 4b. Rigioca (the rematch)
From a game that is **finished**, a player who stayed until the end can press "Rigioca" (`POST /api/games/:gameId/rematch`): a **new game** is created with the same rules and conditions, with the same players invited.
- **Who:** the first one who asks becomes the **creator** of the new game and is in it at once; the others who stayed until the end (the `players` of the finished game, even if they already went back to the hall) are **invited**. Who left while the game was in progress (`usciti`) is not invited. A game that ended because the others left has nobody to invite: no rematch. The usual rules apply to who asks: not in maintenance, terms accepted, not in another game, credits for the fee.
- **How many seats:** **the ones who reached the end** of the finished game: who asks and the invited (`maxPlayers = invitati + 1`), not the table the finished game was created with (who left on the way does not count). A rematch of a game that ended with three players has three seats, even if the table had six.
- **Giving it up ("Ignora"):** an invited player who ignores the invitation tells the server (`POST /api/games/:gameId/rematch/decline`, the id of the new game): they leave the `invitati`, the game has **a seat less** (`maxPlayers - 1`) and `rinunce` counts one more; the ones in the game are told (`rigiocaRifiutata`, with the name) and the lobby does not wait for who gave up ("Aspettiamo 1 giocatore invitato (2 hanno rinunciato)"). If the ones left are **all in**, the game starts by itself as every full game; if **nobody is left** (the creator alone) it goes at once, the creator is told (`rigiocaScaduta` with `motivo: "rifiutata"`: "Nessuno ha accettato di rigiocare") and the finished game can have another rematch. Only an invited player who is not in the game can give up, once; for the others it is "not found" (`404`), or `409` if they are already in. If the server cannot be told, the invitation goes away from the screen all the same.
- **What is copied:** the fee, the way of drawing (creator or by turns), the sounds, and the **settings of the finished game** (not what an admin changed afterwards).
- **By invitation only, always:** the new game is private and never in the public list of the hall; only the invited join it, by id or by code (`invitati`); everybody else is told that the game does not exist. Joining is the confirmation: the **entry fee is charged at the start**, as always, to who is in.
- **Ten minutes:** the invitation ends after 10 minutes (`scadenzaInvito`): nobody else gets in; if the creator is alone the new game is deleted (and the finished one can have another rematch), otherwise it stays for who joined. The timer is armed again after a restart (`riarmaInviti`). The lobby of a rematch says it with a line (`statoInvitati`): "Aspettiamo N giocatori invitati: hanno ancora M minuti per entrare", "Sono entrati tutti gli invitati" or "L’invito è scaduto: chi non è entrato resta fuori". The list of the games of the hall says "Elenco non aggiornato da N secondi" when it has not been refreshed for 10 seconds (the slice keeps `lobbyAggiornataIl`; a failed refresh does not move it).
- **One rematch for each game:** the finished game keeps `rigioca` (`{ gameId, creatore, scadenza }`, in its view for its players); who asks after gets a `409` with the id, and the screen offers to join it.
- **The invitations of a player:** `GET /api/games/rematch-invites` (the hall); the events are `rigiocaProposta` (to the personal room of each invited) and `rigiocaScaduta` (to the creator and to the invited). It is sent when the ten minutes are over and nobody else came in, and also, with `motivo: "annullata"`, when the creator (the last one in the new game) **leaves it before**: the game is deleted, the invited are told (not the one who left), the timer stops and the finished game forgets its rematch, so it can have another one. The client then drops the invitation (the card of the Hall and the button of the end screen, which goes back to "Rigioca con gli stessi"), takes the creator who waits in that lobby back to the Hall ("Nessuno è entrato: l'invito a rigiocare è scaduto"), and a lobby that finds its game gone (404) goes back to the Hall too ("La partita non c'è più").
- **On screen.** At the end of a game a card "Partita terminata" opens the screen, above the sheet, with a three-line summary (`RiepilogoFine`, the collections line larger and the Combocard Reale line in the ink of the obtained, bold for who completed it: the collections the player obtained, the credits the player has now, who completed Combocard Reale; it does not say "credits obtained", because the `gettoni` of a player in the game are the balance and not the prizes) and then, on wide screens inside the same card (on a phone in the bar at the bottom, within reach of the thumb), **"Rigioca con gli stessi"** (`RigiocaPulsante`), the gold button, for who stayed until the end and only when there are at least two players: it asks for the new game and opens its lobby. "Torna alla Hall" is the quiet button next to it (and the gold one when there is nobody to play with). If somebody asked before (`game.rigioca`, or the invitation that arrived by event) it says "Anna ha proposto di rigiocare" and offers **"Entra nella nuova partita"**; who proposed it sees "Vai alla nuova partita". Without the credits for the fee the buttons are off and say how many are needed. In the **hall** the panel **"Inviti a rigiocare"** (`InvitiRigioca`) lists the invitations (who, the fee, the minutes left, counted down by itself) with **"Entra"** and **"Ignora"**; the hall reads them when it opens and the socket reads them again at every connection (`rigioca` slice). The texts say "ottenuto"/"d'ingresso", never words of winning (`docs/CREDITI_DI_GIOCO.md`).

### 5. Winning and the end
- Collections are won automatically, as soon as they are complete (see above)
- The game ends when someone completes the **Combocard Reale**
- At the end, the prizes of the collections nobody won are split equally among all players
- Credits won are credited to the player when the game ends; a player who leaves a game in progress loses the entry credits

## 📁 Project Structure

### Backend Architecture
```
backend/src/
├── config/              # Environment & game constants
├── controllers/         # HTTP request handlers
├── db/                  # Stores (memory and PostgreSQL), migrations, admin script
├── middleware/          # Express middleware (auth, validation, logging)
├── routes/              # API route definitions
├── services/            # Business logic (game, jolly, turns, settings, player, account, admin)
├── sockets/             # Socket.IO real-time handlers
├── utils/               # Utilities (errors, responses, cards)
└── server.js            # Entry point
```

### Frontend Architecture
```
frontend/src/
├── components/          
│   ├── common/         # Reusable UI (Button, Modal, Toast)
│   └── game/           # Game screens (Hall, Lobby, Game)
├── config/             # API & app configuration
├── hooks/              # Custom hooks (useSocket, useToast, useSegnaliTurno)
├── pages/              # Page components
├── services/           # API abstraction layer
├── store/              
│   └── slices/         # Redux slices (player, game, ui)
├── styles/             # CSS styles
├── utils/              # Utility functions
└── App.jsx             # Main app with Redux Provider
```

## 📣 Announcements and maintenance

An admin can talk to all the players and stop what is new, from the "Avvisi" tab of the Amministrazione screen (see [AUTH.md](AUTH.md)).

- **Announcement.** One at a time, text only, up to 280 characters, with a severity (`info` or `importante`) and an optional start and end. It shows as a banner at the top of every screen to who is connected (at once) and to who comes in; the player can close it and does not see it again until the admin publishes another one.
- **Maintenance.** While it is on, nobody new registers, nobody creates or joins a game, and a game that is waiting does not start (not even by itself when it fills): the games in progress finish, the registered players still log in and an admin works as always. A player who is not in a game sees a maintenance screen with the message of the admin and, if there is one, the time it should end; a player in a game sees a banner. When the admin turns it off, the games that were full and waiting start.

## 🔧 Future Enhancements

Already done: persistence on PostgreSQL, accounts with sessions, player history and statistics.

- [ ] Add in-game chat
- [ ] Global leaderboards
- [x] Password recovery (with a code sent to the verified e-mail)
- [ ] Private rooms created and managed by the users
- [ ] Other game parameters changeable by an admin: the six of the game settings are done (API, app and admin screen); the time limit of a turn and the prize shares are still to do
- [ ] Tournament mode
- [ ] Mobile app (React Native)
