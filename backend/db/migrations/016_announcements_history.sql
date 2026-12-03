-- Avvisi: una riga per ogni avviso, con lo storico di tutti.
--
-- Prima `announcement` era una tabella da una riga sola, aggiornata a ogni pubblicazione con un numero di versione.
-- Ora ogni avviso pubblicato è una riga sua: `active` dice se è quello attivo (al massimo uno alla volta, lo garantisce
-- un indice) e pubblicarne uno nuovo disattiva il precedente senza cancellarlo. Il numero di versione sparisce: chi ha
-- chiuso un avviso lo ricorda con l'`id` dell'avviso. Inizio e fine restano facoltativi; `active` non segue l'orologio
-- (la fine di una finestra non lo spegne: lo calcola il server confrontando le date).
--
-- La riga che c'era (se un avviso è mai stato pubblicato) resta, con l'`id` uguale alla sua versione: i numeri che i
-- browser hanno già memorizzato continuano a significare lo stesso avviso, e il prossimo avviso ha un `id` più alto.
-- Se non ne era mai stato pubblicato nessuno, la tabella resta vuota.
--
-- `maintenance` non cambia: resta una riga sola.

ALTER TABLE announcement DROP CONSTRAINT announcement_id_check;

DELETE FROM announcement WHERE version = 0;
UPDATE announcement SET id = version;

ALTER TABLE announcement ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE announcement ADD COLUMN created_by TEXT;
UPDATE announcement SET created_at = COALESCE(updated_at, now()), created_by = updated_by;

ALTER TABLE announcement DROP COLUMN version;

ALTER TABLE announcement ALTER COLUMN id DROP DEFAULT;
CREATE SEQUENCE announcement_id_seq OWNED BY announcement.id;
SELECT setval('announcement_id_seq', COALESCE((SELECT max(id) FROM announcement), 0) + 1, false);
ALTER TABLE announcement ALTER COLUMN id SET DEFAULT nextval('announcement_id_seq');

ALTER TABLE announcement ALTER COLUMN message DROP DEFAULT;
ALTER TABLE announcement ADD CONSTRAINT announcement_message_not_empty CHECK (message <> '');

CREATE UNIQUE INDEX announcement_one_active_idx ON announcement ((true)) WHERE active;
