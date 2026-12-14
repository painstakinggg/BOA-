-- Allow a transaction to omit status while preserving status on other records.
-- Rebuild the table because SQLite/D1 requires a table rebuild to remove NOT NULL.
CREATE TABLE transactions_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tx_type TEXT NOT NULL,
  category TEXT NOT NULL,
  merchant_or_title TEXT NOT NULL,
  description TEXT NOT NULL,
  amount REAL NOT NULL,
  direction TEXT NOT NULL,
  status TEXT,
  balance_after REAL NOT NULL,
  reference_code TEXT NOT NULL,
  is_simulated INTEGER NOT NULL DEFAULT 1,
  occurred_at TEXT NOT NULL
);
INSERT INTO transactions_new (id, account_id, user_id, tx_type, category, merchant_or_title, description, amount, direction, status, balance_after, reference_code, is_simulated, occurred_at)
SELECT id, account_id, user_id, tx_type, category, merchant_or_title, description, amount, direction, status, balance_after, reference_code, is_simulated, occurred_at
FROM transactions;
DROP TABLE transactions;
ALTER TABLE transactions_new RENAME TO transactions;
