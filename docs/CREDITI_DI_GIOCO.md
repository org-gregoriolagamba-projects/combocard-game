# Crediti di gioco

## La regola

I crediti sono **moneta di gioco, senza valore reale**. Non si vendono, non si convertono in denaro né in beni o servizi, non si rimborsano in denaro, e nessun premio del gioco ha un valore reale.

## Perché

Un gioco in cui la sorte decide la vincita e si può puntare o vincere denaro (o qualcosa che vale denaro) è gioco d'azzardo. In Italia si può offrire solo con la concessione dell'Agenzia delle Dogane e dei Monopoli, e offrirlo senza è un reato. ComboCard è un gioco di carte in cui l'estrazione è casuale: ciò che lo tiene un passatempo, e non un gioco d'azzardo, è che i crediti non hanno valore fuori dal gioco. Se la regola cade, cade tutto il resto: i termini d'uso, l'età minima, i fornitori che accettano il servizio.

## Come funziona oggi

- Si parte da 0 crediti e si prendono gratis con «Prendi crediti» (fino a 10.000 per volta).
- I crediti pagano la quota di ingresso delle partite e ricevono i premi, che sono altri crediti.
- Se una partita viene annullata, la quota torna in crediti: è un movimento di crediti, non denaro.
- Eliminando l'account il saldo si azzera, senza rimborso.
- I termini d'uso lo dicono (`TerminiScreen`): «di gioco, senza valore reale: non si comprano con denaro, non si possono convertire in denaro e sono non rimborsabili».

## Cosa non si fa

- Vendere crediti, direttamente o dietro un abbonamento, un acquisto dentro l'app o un «pacchetto».
- Cambiare i crediti in denaro, buoni, prodotti o altri vantaggi con valore.
- Premi, tornei, classifiche o estrazioni con premi reali, anche offerti da uno sponsor.
- Dare crediti in cambio di denaro, di un servizio o di una recensione.
- Aggiungere una libreria o un servizio di pagamento, una rotta di pagamento o di prelievo, o un movimento «in denaro».
- Scrivere nell'app o nel sito simboli e parole di denaro (€, euro) o parole che sanno di scommessa («montepremi», «vincita», «puntata», «scommessa», «prelievo», «incasso», «vincere»): la quota e i premi sono sempre in crediti, e si scrive «crediti in palio» e «ottenere». Il parere dell'avvocato (28/11/2026) lo consiglia, e il test lo controlla.

## Come è protetta

- **Test:** `backend/__tests__/rules/credits-rule.test.js` fa fallire i test se compare una libreria di pagamento, una rotta di pagamento, un nuovo tipo di movimento dei crediti, un simbolo di valuta o una delle parole sopra nelle schermate, o se questa pagina sparisce. Il controllo delle parole guarda le parole da sole: non i nomi nel codice (`collezioneVinta`, il campo `montepremi` dell'API). Un test rosso qui non è un errore da zittire: è la domanda «stiamo cambiando la regola?».
- **Termini d'uso:** il test di `Legal.test.jsx` controlla che dicano che i crediti sono di gioco, senza valore e non rimborsabili.
- **Istruzioni di progetto:** la sezione «Crediti di gioco» di `CLAUDE.md`.

## Se un giorno si vuole cambiarla

Non è una modifica di codice. Prima serve il parere di un avvocato che si occupa di giochi online, perché cambia la natura del servizio. Poi: nuova versione dei termini (`TERMS_VERSION`) con nuova accettazione, informativa sulla privacy, età minima da rivedere, controllo delle norme d'uso di Render, Cloudflare e Resend, e solo allora i test e questa pagina.

Questa pagina descrive una scelta di prodotto e non è un parere legale.
