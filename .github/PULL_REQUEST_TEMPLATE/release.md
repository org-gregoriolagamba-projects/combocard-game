# Pull Request - Release 📦

Release **X.Y.Z**: `develop` → `main`. Issue della release: Closes #

## Novità
-

## Correzioni
-

## Database
Migrazioni nuove (o «nessuna»):

## Configurazione
Variabili d'ambiente nuove o cambiate (o «nessuna»):

## Da sapere per chi aggiorna
-
- (se ci sono nuovi testi legali) chi è già registrato vede la schermata di accettazione al prossimo accesso

## Verifiche
- [ ] **Documentazione rivista** contro il codice (README, GAME_DESIGN, DEPLOYMENT, AUTH, DATABASE, TEST_SUITE, CONTRIBUTING), con la lista di CONTRIBUTING.md
- [ ] `check-docs.mjs --release` senza errori: valori di `legale.js` e `contatti.js` impostati (e-mail, fornitori, conservazioni, data di entrata in vigore)
- [ ] **Registro dei trattamenti** (`docs/REGISTRO_TRATTAMENTI.md`) coerente con l'informativa e con il codice (dati, fornitori, conservazioni); revisione annuale fatta se è passato un anno
- [ ] Versione aggiornata nei quattro pacchetti
- [ ] CI verde, e2e compresi
- [ ] Prova a mano dei flussi cambiati

## Limiti noti
-

## Documenti non riletti per intero
Se qualche documento non è stato riletto tutto, elencalo qui (o «nessuno»).

Closes # <!-- una riga per ogni issue della release -->
