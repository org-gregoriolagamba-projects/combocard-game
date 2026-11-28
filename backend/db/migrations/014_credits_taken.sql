-- I crediti sono di gioco: non si comprano, si prendono. Il movimento che li registra si chiamava
-- 'purchase' (acquisto) e ora si chiama 'credits_taken'. Le righe già scritte cambiano nome.

ALTER TABLE credit_transactions DROP CONSTRAINT IF EXISTS credit_transactions_type_check;

UPDATE credit_transactions SET type = 'credits_taken' WHERE type = 'purchase';

ALTER TABLE credit_transactions
  ADD CONSTRAINT credit_transactions_type_check
  CHECK (type IN ('initial', 'credits_taken', 'game_entry', 'game_payout', 'admin_adjustment', 'game_refund', 'account_closed'));
