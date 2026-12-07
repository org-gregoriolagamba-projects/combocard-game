-- Il mini tutorial: si mostra al primo accesso in Hall a chi non l'ha mai visto (anche a chi era già registrato),
-- e il «già visto» sta sul server, per giocatore: lo stesso account su un altro telefono non lo rivede.
--
-- NULL = non ancora visto. I giocatori esistenti partono da NULL e lo vedono al prossimo accesso.
-- Si salva solo la prima volta (visto, finito o saltato): rivederlo a richiesta non cambia la data.

ALTER TABLE players ADD COLUMN tutorial_seen_at TIMESTAMPTZ;
