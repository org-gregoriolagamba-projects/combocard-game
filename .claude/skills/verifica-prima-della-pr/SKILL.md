---
name: verifica-prima-della-pr
description: Verifica che i test vadano a buon fine (compresi quelli PostgreSQL), che la copertura delle righe e dei rami modificati sia al 100% e che lint, documenti ed e2e passino, PRIMA di ogni `git push` e di ogni PR. Usala SEMPRE quando una modifica è finita o sta per essere pubblicata, quando stai per dire "è pronto", "apro la PR", "faccio il push", dopo aver corretto un test fallito in CI, e per la PR di release da develop a main, anche se la modifica sembra piccola (una frase di testo, una riga di configurazione). Un hook blocca push e PR finché non esiste il timbro di questa verifica sullo stato che si pubblica.
---

# verifica-prima-della-pr

La CI di questo progetto è lenta (e2e) e ogni giro fallito costa all'utente un'attesa e una unione rimandata. Quasi tutti i
fallimenti passati erano evitabili in locale: test PostgreSQL scritti ma mai eseguiti, test instabili provati una volta
sola, parole vietate nelle schermate (`credits-rule.test.js` legge tutto `frontend/src`), e2e che dipendono dalla lingua
del browser. Questa skill chiude quel buco: **si verifica lo stato esatto che si pubblica, con gli stessi strumenti
della CI**, e solo allora si pubblica.

## Cosa si garantisce

1. **Test sempre verdi.** Backend **con i test PostgreSQL attivi** (nessun test saltato), frontend, e2e su chromium con
   PostgreSQL (nessun e2e saltato), test degli script di CI, lint, documenti.
2. **Copertura al 100% di ciò che si cambia.** Ogni riga eseguibile e ogni ramo (`if`, ternario, `||`, `??`) aggiunto o
   modificato rispetto a `develop` deve essere eseguito da un test. Non si chiede il 100% globale (oggi è ~90% righe nel
   backend e ~92% nel frontend, e il 100% delle righe eseguite non dice che i test siano buoni): si chiede che nessuna
   modifica nuova resti senza prova, e la CI impedisce che la copertura globale scenda (soglie in `jest.config.js` e
   `vite.config.mjs`).

## Procedura

1. **Committa tutto.** Il timbro vale per l'albero di un commit, non per file sciolti.
2. **Lancia la verifica** dalla radice del repository:
   `bash .claude/skills/verifica-prima-della-pr/scripts/verifica.sh`
   Fa solo ciò che serve alle modifiche (confronta con `develop`, o con `main` se sei su `develop`): lint e documenti
   sempre; backend e frontend con la copertura se toccati; e2e se toccati backend, frontend o e2e; test degli script di CI
   se toccati. Al primo uso installa un PostgreSQL di prova (PGlite) in una cartella temporanea: non tocca nessun database
   vero. Dura qualche minuto (circa 10–15 con gli e2e): lancialo in background e guarda l'esito, non rifarlo a ogni riga.
   Per un lavoro solo di documenti o di configurazione senza e2e puoi usare `--senza-e2e` **solo** se non hai toccato
   `backend/`, `frontend/` o `e2e/` (con quei file lo script li esegue comunque).
3. **Se fallisce, correggi la causa.** Un test rosso va capito, non modificato per farlo passare. Se la causa è un test
   instabile (a volte passa, a volte no) non basta un'esecuzione verde: rilancialo da solo almeno 25–30 volte di fila e
   cerca il motivo (tempi, dati casuali, lingua del browser). Se mancano righe o rami coperti, scrivi il test che li
   esegue; se il codice non serve, toglilo.
4. **Se supera**, lo script scrive `.claude/.verifica-ok` con l'albero del commit. L'hook
   `.claude/hooks/verifica-prima-della-push.sh` lascia passare `git push` e la creazione della PR solo se il timbro
   coincide con `HEAD` e non ci sono modifiche non committate. **Ogni nuovo commit invalida il timbro**: dopo una
   correzione si rilancia la verifica (per questo conviene correggere tutto prima, non un pezzo alla volta).
5. **Pubblica e scrivi nella PR cosa hai verificato** con i numeri veri (test passati, copertura, e2e), e dichiara ciò
   che non hai potuto provare (Firefox, Safari, dispositivi veri): non è un'omissione, è un'informazione.

## Quando qualcosa non si può eseguire

Non pubblicare e dirlo all'utente prima, con il motivo. Il PostgreSQL di prova esiste proprio per i test del database; se
non si installa (rete assente), è un blocco da segnalare, non un test da lasciare «alla CI».

## Dettagli utili

- `copertura-modifiche.mjs` (anche da solo, dopo i test con `--coverage`): confronta `git diff --unified=0` con i
  report `lcov` di backend e frontend e stampa `file:riga riga non coperta` o `ramo non coperto`. Le sue prove: `node --test
  .claude/skills/verifica-prima-della-pr/scripts/copertura-modifiche.test.mjs`.
- Per fermare i processi di prova si usa il PID della porta in ascolto (3000, 3001, 54329), mai `pkill -f nome`: il nome
  è anche nella riga di comando della shell e la chiude.
- Mai puntare i test al database vero `combocard` (vedi la regola sul database di prova nel progetto).
