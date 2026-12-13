import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import Database from "better-sqlite3";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const db = new Database(":memory:");
db.pragma("foreign_keys = ON");

try {
  for (const filename of ["0001_initial_schema.sql", "0002_seed_reference_data.sql", "0003_auth_security_controls.sql", "0004_transaction_pin.sql", "0005_login_otp.sql"]) {
    const sql = readFileSync(path.join(root, "migrations", filename), "utf8");
    db.exec(sql);
  }

  const expectedCounts = {
    roles: 2,
    products: 6,
    users: 3,
    accounts: 5,
    transactions: 16,
    recipients: 3,
    billers: 3,
    bill_payments: 3,
    notifications: 4,
    cart_items: 3,
    rewards: 2,
    reward_events: 4,
    statements: 3,
    transaction_pin_security: 0,
    login_challenges: 0,
  };

  for (const [table, expected] of Object.entries(expectedCounts)) {
    const row = db.prepare(`SELECT COUNT(*) AS count FROM "${table}"`).get();
    assert.equal(Number(row.count), expected, `Unexpected seed row count for ${table}`);
  }

  const foreignKeyErrors = db.pragma("foreign_key_check");
  assert.equal(foreignKeyErrors.length, 0, "Seed migrations contain foreign-key violations");

  const demoCustomer = db.prepare(
    "SELECT id, password_hash FROM users WHERE email = ?",
  ).get("customer@meridiancrest.demo");
  assert.ok(demoCustomer, "Primary demo customer is missing");
  assert.equal(demoCustomer.password_hash, null, "Demo customer should use the passwordless demo-entry flow");

  const admin = db.prepare(
    "SELECT id, password_hash FROM users WHERE email = ?",
  ).get("admin@meridiancrest.demo");
  assert.ok(admin, "Demo administrator profile is missing");
  assert.equal(admin.password_hash, null, "Unclaimed demo administrator should not have a password hash");

  console.log("Migration smoke test passed.");
  console.log("Validated schema, reference data, demo profiles, seed counts, and foreign-key integrity.");
} finally {
  db.close();
}
