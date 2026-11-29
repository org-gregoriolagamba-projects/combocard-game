-- L'e-mail dell'account e i codici che la verificano.
--
-- L'indirizzo si salva in minuscolo e non è verificato finché non torna il codice mandato a quell'indirizzo.
-- L'unicità vale solo tra gli indirizzi verificati: chi si registra con l'indirizzo di un altro non lo occupa,
-- lo ottiene chi lo verifica per primo. Gli account che esistono restano senza e-mail.

ALTER TABLE user_accounts
  ADD COLUMN email TEXT,
  ADD COLUMN email_verified_at TIMESTAMPTZ,
  ADD CONSTRAINT user_accounts_email_check CHECK (email IS NULL OR (email = lower(email) AND char_length(email) <= 254)),
  ADD CONSTRAINT user_accounts_email_verified_check CHECK (email_verified_at IS NULL OR email IS NOT NULL);

CREATE UNIQUE INDEX user_accounts_verified_email_idx ON user_accounts (email) WHERE email_verified_at IS NOT NULL;

-- Un codice per ogni account e scopo: uno nuovo sostituisce il vecchio, uno usato si cancella.
-- Si salva solo l'hash del codice, e l'indirizzo a cui è stato mandato (un codice non vale per un altro).
-- 'password_reset' serve al recupero della password.
CREATE TABLE email_codes (
  player_id   TEXT NOT NULL REFERENCES players (id) ON DELETE CASCADE,
  purpose     TEXT NOT NULL CHECK (purpose IN ('verify_email', 'password_reset')),
  email       TEXT NOT NULL,
  code_hash   TEXT NOT NULL,
  attempts    INTEGER NOT NULL DEFAULT 0,
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, purpose)
);

CREATE INDEX email_codes_expires_idx ON email_codes (expires_at);
