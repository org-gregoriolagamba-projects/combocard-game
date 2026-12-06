/**
 * RegoleGioco Component
 *
 * The full rules of the game and how it works, in plain words, for the
 * "Come si gioca" section under the collections. No value that can change in time is
 * written here (the number of players, the seconds of wait or of choice, the shares of
 * the prize): those are settings of the server and the screen shows the ones of the game.
 * The only numbers are the ones that are the game itself: the sheet of 25 cards, the deck of 40.
 */

import React from "react";
import PropTypes from "prop-types";

const COLLEZIONI = [
  { tipo: "tris", nome: "Tris", regola: "tre carte coperte con lo stesso valore (una riga della cartella)." },
  { tipo: "sequenza", nome: "Sequenza", regola: "quattro valori di fila coperti, di semi qualsiasi (per esempio Tre, Quattro, Cinque, Sei). Dopo il Re non si riparte dall'Asso." },
  { tipo: "scopa", nome: "Scopa", regola: "cinque carte coperte dello stesso seme (una colonna), anche non vicine." },
  { tipo: "napola", nome: "Napola", regola: "tre carte coperte con lo stesso valore e due con un altro valore." },
  { tipo: "combocard_reale", nome: "Combocard Reale", regola: "quattro valori di fila coperti, tutti dello stesso seme. Chiude la partita." },
];

function Sezione({ titolo, children }) {
  return (
    <section className="space-y-1.5">
      <h4 className="titolo text-base text-testo">{titolo}</h4>
      {children}
    </section>
  );
}

Sezione.propTypes = { titolo: PropTypes.string.isRequired, children: PropTypes.node };

function RegoleGioco() {
  return (
    <div className="space-y-4 pb-3 text-sm leading-relaxed text-testo-2 [text-wrap:pretty]">
      <Sezione titolo="Lo scopo">
        <p>
          Completare per primo le collezioni sulla tua cartella. Ogni collezione ottenuta ti porta una parte dei
          crediti in palio.
        </p>
      </Sezione>

      <Sezione titolo="Come funziona una partita">
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            All&apos;inizio ogni giocatore paga i crediti d&apos;ingresso: messi insieme formano i crediti in palio.
          </li>
          <li>La partita parte quando il creatore la avvia, o da sola se si riempie.</li>
          <li>Ognuno riceve una cartella di 25 carte diverse, prese dal mazzo napoletano da 40.</li>
          <li>
            Estrae una carta alla volta, con una breve attesa tra una e l&apos;altra. Di norma estraggono a turno tutti
            i giocatori: il sistema sceglie chi, a giro, e il tempo che resta lo vedono tutti. Chi non estrae entro il
            tempo limite riceve un cartellino giallo e la carta esce da sola; la seconda volta è cartellino rosso e
            non estrae più, ma continua a giocare. Se il creatore ha scelto di estrarre da solo, estrae lui. Chi crea la
            partita sceglie il ritmo (Tranquillo, Normale o Veloce): cambiano l&apos;attesa tra le carte e il tempo del
            turno, e nel ritmo Tranquillo non ci sono i cartellini. La carta uscita si rivela a tutti.
          </li>
          <li>
            Se la carta è sulla tua cartella si copre da sola con un sigillo: non devi fare niente. Quando una
            collezione si completa, si ottiene da sola.
          </li>
        </ol>
      </Sezione>

      <Sezione titolo="La cartella">
        <p>
          I valori stanno nelle righe (Asso, Due, Tre, Quattro, Cinque, Sei, Sette, Fante, Cavallo, Re), i semi nelle
          colonne (Denari, Coppe, Spade, Bastoni). I posti vuoti sono le carte che non hai: se una di queste esce, il posto mostra un pallino con l&apos;anello. La posizione serve solo a
          leggere meglio: per completare conta quali carte sono coperte, non dove stanno. Tocca una carta, della cartella o tra quelle uscite, per ingrandirla; durante il Jolly la ingrandisci tenendola premuta.
        </p>
      </Sezione>

      <Sezione titolo="Le collezioni">
        <ul className="space-y-1.5">
          {COLLEZIONI.map(({ tipo, nome, regola }) => (
            <li key={tipo}>
              <strong className="text-testo">{nome}</strong>: {regola}
            </li>
          ))}
        </ul>
        <p>
          Ogni collezione si ottiene una volta sola per partita, dal primo che la completa. Se più giocatori la
          completano con la stessa estrazione, si dividono il premio in parti uguali.
        </p>
      </Sezione>

      <Sezione titolo="Il Jolly">
        <p>
          Il Jolly è un aiuto speciale: lo puoi usare una sola volta in tutta la partita. Serve quando a una
          collezione manca <strong className="text-testo">una sola carta</strong>: lui la fa comparire al posto di
          un&apos;altra carta della tua cartella.
        </p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Tocca «Jolly» sulla collezione a cui manca una sola carta.</li>
          <li>Scegli una carta della cartella non ancora coperta. Quelle che puoi scegliere sono illuminate.</li>
          <li>Prima di confermare ti dice in che carta si trasforma. Poi la copre subito.</li>
        </ol>
        <p>Come cambia la carta dipende dalla collezione:</p>
        <ul className="space-y-1">
          <li>Tris, Sequenza e Napola: cambia il numero della carta, il seme resta lo stesso.</li>
          <li>Scopa: cambia il seme, il numero resta lo stesso.</li>
        </ul>
        <p>
          Il Jolly non può chiudere la partita. Per la Combocard Reale non si usa, e non te lo lascia usare se la
          carta che diventerebbe completasse anche la Combocard Reale. Non può diventare una carta che hai già
          nella cartella, e non si usa su una collezione già ottenuta.
        </p>
      </Sezione>

      <Sezione titolo="Come finisce">
        <p>
          La partita finisce quando qualcuno completa la Combocard Reale. Finisce anche se tutti gli altri giocatori escono: chi resta ottiene i premi non ancora assegnati. I premi delle collezioni che nessuno ha
          ottenuto si dividono in parti uguali tra tutti i giocatori. I crediti ottenuti restano tuoi. Se esci prima della
          fine, perdi i crediti d&apos;ingresso.
        </p>
      </Sezione>
    </div>
  );
}

export default RegoleGioco;
