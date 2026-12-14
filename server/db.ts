import Database from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';
import { generateRefCode } from './auth.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'meridian_banking_demo.sqlite');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      username TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      greeting_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      address_line TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      postal_code TEXT NOT NULL,
      password_hash TEXT,
      role_id INTEGER NOT NULL REFERENCES roles(id),
      membership_tier TEXT NOT NULL DEFAULT 'Preferred Rewards Platinum',
      two_factor_enabled INTEGER NOT NULL DEFAULT 1,
      paperless_statements INTEGER NOT NULL DEFAULT 1,
      login_alerts INTEGER NOT NULL DEFAULT 1,
      notify_transfers INTEGER NOT NULL DEFAULT 1,
      notify_bill_pay INTEGER NOT NULL DEFAULT 1,
      notify_deposits INTEGER NOT NULL DEFAULT 1,
      notify_security INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role_name TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      code TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      institution_name TEXT NOT NULL,
      account_type TEXT NOT NULL,
      nickname TEXT NOT NULL,
      masked_number TEXT NOT NULL,
      available_balance REAL NOT NULL,
      current_balance REAL NOT NULL,
      credit_limit REAL,
      apy_or_apr TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      tx_type TEXT NOT NULL,
      category TEXT NOT NULL,
      merchant_or_title TEXT NOT NULL,
      description TEXT NOT NULL,
      amount REAL NOT NULL,
      direction TEXT NOT NULL,
      status TEXT NOT NULL,
      balance_after REAL NOT NULL,
      reference_code TEXT NOT NULL,
      is_simulated INTEGER NOT NULL DEFAULT 1,
      occurred_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS recipients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      bank_name TEXT NOT NULL,
      account_ending TEXT NOT NULL,
      is_zelle_enrolled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transfers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      source_account_id INTEGER NOT NULL REFERENCES accounts(id),
      destination_account_id INTEGER REFERENCES accounts(id),
      recipient_id INTEGER REFERENCES recipients(id),
      transfer_kind TEXT NOT NULL,
      amount REAL NOT NULL,
      memo TEXT NOT NULL,
      status TEXT NOT NULL,
      reference_code TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS billers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      account_number_masked TEXT NOT NULL,
      default_amount REAL NOT NULL,
      auto_pay_enabled INTEGER NOT NULL DEFAULT 0,
      due_day INTEGER NOT NULL DEFAULT 15,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bill_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      biller_id INTEGER NOT NULL REFERENCES billers(id) ON DELETE CASCADE,
      biller_name TEXT NOT NULL,
      account_id INTEGER NOT NULL REFERENCES accounts(id),
      amount REAL NOT NULL,
      scheduled_date TEXT NOT NULL,
      memo TEXT NOT NULL,
      status TEXT NOT NULL,
      reference_code TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS check_deposits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      account_id INTEGER NOT NULL REFERENCES accounts(id),
      amount REAL NOT NULL,
      check_number TEXT NOT NULL,
      front_image_data TEXT NOT NULL,
      back_image_data TEXT NOT NULL,
      status TEXT NOT NULL,
      reference_code TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      name TEXT NOT NULL,
      tagline TEXT NOT NULL,
      description TEXT NOT NULL,
      benefits_json TEXT NOT NULL,
      features_json TEXT NOT NULL,
      eligibility TEXT NOT NULL,
      rate_label TEXT NOT NULL,
      annual_fee TEXT NOT NULL,
      cart_price REAL NOT NULL DEFAULT 0,
      is_featured INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      UNIQUE(user_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES products(id),
      product_name TEXT NOT NULL,
      account_type TEXT NOT NULL,
      nickname TEXT NOT NULL,
      initial_deposit REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      reference_code TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rewards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      points_balance INTEGER NOT NULL,
      tier TEXT NOT NULL,
      next_tier TEXT NOT NULL,
      points_to_next_tier INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reward_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      points_delta INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS statements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      period_label TEXT NOT NULL,
      statement_date TEXT NOT NULL,
      opening_balance REAL NOT NULL,
      closing_balance REAL NOT NULL,
      total_credits REAL NOT NULL,
      total_debits REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER,
      actor_email TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  seedInitialData();
}

function seedInitialData(): void {
  const roleCount = (db.prepare('SELECT COUNT(*) as count FROM roles').get() as { count: number }).count;
  if (roleCount === 0) {
    db.prepare('INSERT INTO roles (name, description) VALUES (?, ?)').run(
      'customer',
      'Standard simulated retail banking customer'
    );
    db.prepare('INSERT INTO roles (name, description) VALUES (?, ?)').run(
      'admin',
      'Simulated banking operations administrator'
    );
  }

  const productCount = (db.prepare('SELECT COUNT(*) as count FROM products').get() as { count: number }).count;
  if (productCount === 0) {
    const insertProduct = db.prepare(`
      INSERT INTO products (category, name, tagline, description, benefits_json, features_json, eligibility, rate_label, annual_fee, cart_price, is_featured)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seedProducts = [
      [
        'Checking',
        'Meridian Advantage Checking',
        'Everyday checking built for effortless digital banking',
        'A flexible simulated checking account with instant internal transfers, Zelle-style recipient payments, mobile check deposits, and zero minimum balance stress.',
        JSON.stringify([
          'No monthly maintenance fee with qualifying balance or direct deposit',
          'Free simulated ATM access across 16,000+ partner locations',
          'Instant mobile check deposit preview and tracking',
          'Preferred Rewards tier balance multiplier eligibility'
        ]),
        JSON.stringify([
          'Overdraft Balance Protection alerts',
          'Real-time simulated transaction notifications',
          'Paperless monthly statements',
          '24/7 digital card lock controls'
        ]),
        'Available to all US demonstration profiles aged 18+.',
        '0.45% APY',
        '$0/mo (waivable)',
        0,
        1
      ],
      [
        'Savings',
        'Advantage High-Yield Savings',
        'Grow reserves faster with tiered Preferred Rewards rates',
        'Our signature simulated savings vehicle pairing competitive variable APY with instant liquidity to your Advantage Checking account.',
        JSON.stringify([
          '4.15% APY on balances above $10,000',
          'Up to 20% interest rate booster for Preferred Rewards members',
          'Automatic round-up and recurring savings rules',
          'Simulated FDIC-style coverage up to $250,000'
        ]),
        JSON.stringify([
          'Same-day internal transfer settlement',
          'Goal-based sub-tracking',
          'Monthly compound interest statements'
        ]),
        'Open with $100 simulated initial deposit.',
        '4.15% APY',
        '$0',
        25,
        1
      ],
      [
        'Credit Cards',
        'Meridian Premier Visa® Card',
        'Unlimited 2% cash rewards on every everyday purchase',
        'A versatile Visa credit card built for travel, dining, and daily purchases with transparent balance tracking and zero foreign transaction fees.',
        JSON.stringify([
          'Unlimited 2% cash back on all eligible purchases',
          '3% bonus back on dining and travel categories',
          'Up to 75% Preferred Rewards points boost',
          'Zero simulated foreign transaction fees'
        ]),
        JSON.stringify([
          'Instant card freeze/unfreeze',
          'EMV contactless tap-to-pay ready',
          'Real-time spending category analytics'
        ]),
        'Subject to simulated credit profile review (680+ recommended).',
        '18.99% Variable APR',
        '$0 Annual Fee',
        0,
        1
      ],
      [
        'CDs',
        '12-Month Fixed Term Certificate of Deposit',
        'Lock in a guaranteed simulated yield for 12 months',
        'Protect principal from rate fluctuations with a fixed 12-month maturity term and predictable monthly or maturity interest payouts.',
        JSON.stringify([
          '4.85% APY locked for full 12-month term',
          'No market volatility exposure',
          'Automatic renewal grace window of 10 days'
        ]),
        JSON.stringify([
          'Minimum $1,000 simulated opening deposit',
          'Flexible interest disbursement schedule',
          'Dedicated maturity reminders'
        ]),
        'Available to existing Meridian Commercial checking or savings holders.',
        '4.85% APY',
        '$0',
        1000,
        0
      ],
      [
        'Wealth & Loans',
        'Identity & Credit Shield Plus',
        'Comprehensive dark-web, credit bureau, and wire alert suite',
        'An optional simulated protection package adding proactive credit score monitoring, instant wire threshold verification, and document vaulting.',
        JSON.stringify([
          'Three-bureau simulated score change alerts',
          'Real-time high-value transfer confirmation prompts',
          'Encrypted digital statement archive'
        ]),
        JSON.stringify([
          'Monthly simulated credit health report',
          'Lost wallet rapid card replacement workflow',
          'Dedicated priority support queue'
        ]),
        'Open to all active Meridian Commercial Bank demonstration customers.',
        'Flat Monthly Plan',
        '$12.00 / mo',
        12,
        0
      ],
      [
        'Wealth & Loans',
        'Meridian Travel & Concierge Pass',
        'Airport lounge access and travel protection add-on',
        'Pair with any Meridian Premier Visa or Checking account for worldwide lounge passes, rental collision waivers, and priority travel support.',
        JSON.stringify([
          '6 complimentary global lounge visits per year',
          'Trip delay and baggage protection coverage',
          'Zero-fee foreign currency exchange guidance'
        ]),
        JSON.stringify([
          'Digital QR lounge membership card',
          'Instant travel notice registration',
          '24/7 travel disruption concierge'
        ]),
        'Available for Premier Visa and Preferred Rewards members.',
        'Annual Add-On',
        '$49.00 / yr',
        49,
        0
      ]
    ];

    for (const prod of seedProducts) {
      insertProduct.run(...prod);
    }
  }

  const customerRoleId = (db.prepare("SELECT id FROM roles WHERE name = 'customer'").get() as { id: number }).id;
  const adminRoleId = (db.prepare("SELECT id FROM roles WHERE name = 'admin'").get() as { id: number }).id;

  const existingDemoUser = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get('customer@meridiancommercial.demo') as { id: number } | undefined;

  if (!existingDemoUser) {
    const now = new Date().toISOString();
    const res = db
      .prepare(
        `INSERT INTO users (
          email, username, full_name, greeting_name, phone, address_line, city, state, postal_code,
          password_hash, role_id, membership_tier, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        'customer@meridiancommercial.demo',
        'demo.customer',
        'Jordan Mercer',
        'Customer',
        '(555) 234-8910',
        '450 Market Street, Suite 1200',
        'San Francisco',
        'CA',
        '94105',
        null,
        customerRoleId,
        'Preferred Rewards Member',
        now,
        now
      );

    const userId = Number(res.lastInsertRowid);
    seedCustomerPortfolio(userId);
  }

  const existingSecondCustomer = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get('alex.rivera@meridiancommercial.demo') as { id: number } | undefined;

  if (!existingSecondCustomer) {
    const now = new Date().toISOString();
    const res2 = db
      .prepare(
        `INSERT INTO users (
          email, username, full_name, greeting_name, phone, address_line, city, state, postal_code,
          password_hash, role_id, membership_tier, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        'alex.rivera@meridiancommercial.demo',
        'alex.rivera',
        'Alex Rivera',
        'Alex',
        '(555) 819-4421',
        '780 Pine Avenue, Apt 4B',
        'Seattle',
        'WA',
        '98101',
        null,
        customerRoleId,
        'Preferred Rewards Gold',
        now,
        now
      );
    const user2Id = Number(res2.lastInsertRowid);

    const insertAcc = db.prepare(
      `INSERT INTO accounts (user_id, institution_name, account_type, nickname, masked_number, available_balance, current_balance, credit_limit, apy_or_apr, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?)`
    );
    const chk2 = Number(
      insertAcc.run(user2Id, 'Meridian Commercial Bank', 'Checking', 'Alex Everyday Checking - 9104', '•••• 9104', 8420.15, 8420.15, null, '0.45% APY', now).lastInsertRowid
    );
    const sav2 = Number(
      insertAcc.run(user2Id, 'Meridian Commercial Bank', 'Savings', 'Alex Reserve Savings - 5519', '•••• 5519', 41250.00, 41250.00, null, '4.15% APY', now).lastInsertRowid
    );
    db.prepare(
      `INSERT INTO rewards (user_id, points_balance, tier, next_tier, points_to_next_tier) VALUES (?, ?, ?, ?, ?)`
    ).run(user2Id, 18400, 'Preferred Rewards Gold', 'Preferred Rewards Platinum', 6600);

    db.prepare(
      `INSERT INTO transactions (account_id, user_id, tx_type, category, merchant_or_title, description, amount, direction, status, balance_after, reference_code, is_simulated, occurred_at)
       VALUES (?, ?, 'Direct Deposit', 'Income', 'Northstar Systems Payroll', 'Simulated bi-weekly payroll deposit', 3250.00, 'credit', 'Completed', 8420.15, ?, 1, ?)`
    ).run(chk2, user2Id, generateRefCode('TX'), '2026-12-10T09:00:00.000Z');
    db.prepare(
      `INSERT INTO transactions (account_id, user_id, tx_type, category, merchant_or_title, description, amount, direction, status, balance_after, reference_code, is_simulated, occurred_at)
       VALUES (?, ?, 'Interest Credit', 'Interest', 'Monthly Savings Yield', 'Simulated monthly APY credit', 142.30, 'credit', 'Completed', 41250.00, ?, 1, ?)`
    ).run(sav2, user2Id, generateRefCode('TX'), '2026-12-01T08:00:00.000Z');
  }

  const existingAdmin = db
    .prepare('SELECT id FROM users WHERE role_id = ?')
    .get(adminRoleId) as { id: number } | undefined;

  if (!existingAdmin) {
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO users (
        email, username, full_name, greeting_name, phone, address_line, city, state, postal_code,
        password_hash, role_id, membership_tier, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'admin@meridiancommercial.demo',
      'bank.admin',
      'Operations Administrator',
      'Admin',
      '(555) 100-0001',
      '100 Meridian Plaza, Floor 14',
      'San Francisco',
      'CA',
      '94105',
      null,
      adminRoleId,
      'Administrator',
      now,
      now
    );
  }
}

export function seedCustomerPortfolio(userId: number): void {
  const now = new Date().toISOString();
  const insertAcc = db.prepare(
    `INSERT INTO accounts (user_id, institution_name, account_type, nickname, masked_number, available_balance, current_balance, credit_limit, apy_or_apr, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?)`
  );

  // 1. Credit Card Account
  const ccId = Number(
    insertAcc.run(
      userId,
      'Meridian Commercial Bank',
      'Credit Card',
      'Credit Card Visa - 6788',
      '•••• 6788',
      12534.22,
      2465.78,
      15000.00,
      '18.99% APR',
      now
    ).lastInsertRowid
  );

  // 2. Savings Account
  const savId = Number(
    insertAcc.run(
      userId,
      'Meridian Commercial Bank',
      'Savings',
      'Advantage Savings - 2388',
      '•••• 2388',
      227476.78,
      227476.78,
      null,
      '4.15% APY',
      now
    ).lastInsertRowid
  );

  // 3. Checking Account
  const chkId = Number(
    insertAcc.run(
      userId,
      'Meridian Commercial Bank',
      'Checking',
      'Advantage Checking - 4102',
      '•••• 4102',
      14820.45,
      14965.45,
      null,
      '0.45% APY',
      now
    ).lastInsertRowid
  );

  const insertTx = db.prepare(
    `INSERT INTO transactions (account_id, user_id, tx_type, category, merchant_or_title, description, amount, direction, status, balance_after, reference_code, is_simulated, occurred_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
  );

  const seededTxs = [
    // Checking transactions
    [chkId, 'Direct Deposit', 'Income', 'Pacific Horizon Tech Payroll', 'Simulated bi-weekly payroll direct deposit', 4850.00, 'credit', 'Completed', 14820.45, '2026-12-11T09:15:00.000Z'],
    [chkId, 'Bill Payment', 'Utilities', 'Bay Area Electric & Gas', 'Monthly simulated utility payment', 184.55, 'debit', 'Completed', 9970.45, '2026-12-09T14:22:00.000Z'],
    [chkId, 'Debit Purchase', 'Groceries', 'Harbor Market Organics', 'Grocery purchase (simulated)', 142.30, 'debit', 'Completed', 10155.00, '2026-12-07T17:40:00.000Z'],
    [chkId, 'Zelle® Transfer', 'Transfer', 'Zelle® to Maya Lin', 'Dinner split (simulated)', 68.00, 'debit', 'Completed', 10297.30, '2026-12-05T20:10:00.000Z'],
    [chkId, 'Check Deposit', 'Deposit', 'Mobile Check Deposit #1042', 'Simulated mobile check deposit', 650.00, 'credit', 'Completed', 10365.30, '2026-12-02T11:05:00.000Z'],
    [chkId, 'Debit Purchase', 'Subscriptions', 'CloudStream Media', 'Monthly streaming plan (simulated)', 19.99, 'debit', 'Pending', 14800.46, '2026-12-12T08:00:00.000Z'],
    // Savings transactions
    [savId, 'Interest Credit', 'Interest', 'Monthly Preferred Rewards Interest', 'Simulated 4.15% APY monthly dividend', 782.40, 'credit', 'Completed', 227476.78, '2026-12-01T08:00:00.000Z'],
    [savId, 'Internal Transfer', 'Transfer', 'Auto-Save from Checking •••• 4102', 'Recurring simulated savings transfer', 1500.00, 'credit', 'Completed', 226694.38, '2026-11-28T09:00:00.000Z'],
    [savId, 'Interest Credit', 'Interest', 'November Preferred Rewards Interest', 'Simulated monthly APY credit', 776.12, 'credit', 'Completed', 225194.38, '2026-11-01T08:00:00.000Z'],
    // Credit Card transactions
    [ccId, 'Card Purchase', 'Dining', 'Bistro Clementine', 'Restaurant dining charge (simulated)', 118.40, 'debit', 'Completed', 2465.78, '2026-12-10T21:14:00.000Z'],
    [ccId, 'Card Purchase', 'Travel', 'Cascadia Airlines', 'Flight booking (simulated)', 642.00, 'debit', 'Completed', 2347.38, '2026-12-06T13:30:00.000Z'],
    [ccId, 'Card Purchase', 'Shopping', 'Nordic Home Goods', 'Household furnishings (simulated)', 289.18, 'debit', 'Completed', 1705.38, '2026-12-04T16:45:00.000Z'],
    [ccId, 'Card Payment', 'Payment', 'Payment from Checking •••• 4102', 'Thank you - simulated card payment', 950.00, 'credit', 'Completed', 1416.20, '2026-12-01T10:00:00.000Z'],
    [ccId, 'Card Purchase', 'Transit', 'Metro City Transit Pass', 'Monthly commuter pass (simulated)', 96.00, 'debit', 'Completed', 2366.20, '2026-11-29T07:50:00.000Z'],
  ] as const;

  for (const tx of seededTxs) {
    insertTx.run(tx[0], userId, tx[1], tx[2], tx[3], tx[4], tx[5], tx[6], tx[7], tx[8], generateRefCode('TX'), tx[9]);
  }

  // Recipients
  const insertRecip = db.prepare(
    `INSERT INTO recipients (user_id, name, email, phone, bank_name, account_ending, is_zelle_enrolled, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
  );
  insertRecip.run(userId, 'Maya Lin', 'maya.lin@example.demo', '(555) 390-1122', 'Pacific Federal Demo', '•••• 8812', now);
  insertRecip.run(userId, 'Marcus Vance', 'm.vance@example.demo', '(555) 742-9088', 'Meridian Commercial Bank', '•••• 3304', now);
  insertRecip.run(userId, 'Claire Sterling', 'claire.s@example.demo', '(555) 602-4519', 'Summit Credit Union Demo', '•••• 1940', now);

  // Billers
  const insertBiller = db.prepare(
    `INSERT INTO billers (user_id, name, category, account_number_masked, default_amount, auto_pay_enabled, due_day, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const b1 = Number(insertBiller.run(userId, 'Bay Area Electric & Gas', 'Utilities', '•••• 7741', 184.55, 1, 18, now).lastInsertRowid);
  const b2 = Number(insertBiller.run(userId, 'Metro Fiber Internet', 'Internet & Cable', '•••• 2094', 79.99, 1, 22, now).lastInsertRowid);
  const b3 = Number(insertBiller.run(userId, 'Harbor Residential HOA', 'Housing', '•••• 5502', 425.00, 0, 1, now).lastInsertRowid);

  // Bill payments
  const insertPayment = db.prepare(
    `INSERT INTO bill_payments (user_id, biller_id, biller_name, account_id, amount, scheduled_date, memo, status, reference_code, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertPayment.run(userId, b1, 'Bay Area Electric & Gas', chkId, 184.55, '2026-12-09', 'December Electric Bill', 'Completed', generateRefCode('BP'), '2026-12-09T14:22:00.000Z');
  insertPayment.run(userId, b2, 'Metro Fiber Internet', chkId, 79.99, '2026-12-22', 'Auto-Pay Fiber Service', 'Scheduled', generateRefCode('BP'), '2026-12-11T08:00:00.000Z');
  insertPayment.run(userId, b3, 'Harbor Residential HOA', chkId, 425.00, '2026-11-28', 'Cancelled duplicate schedule', 'Cancelled', generateRefCode('BP'), '2026-11-25T15:10:00.000Z');

  // Notifications (3 unread to match cart badge / activity realism)
  const insertNotif = db.prepare(
    `INSERT INTO notifications (user_id, category, title, message, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  insertNotif.run(userId, 'Account', 'Direct Deposit Received', 'A simulated direct deposit of $4,850.00 posted to Advantage Checking - 4102.', 0, '2026-12-11T09:15:00.000Z');
  insertNotif.run(userId, 'Payment', 'Scheduled Bill Payment Reminder', 'Your simulated $79.99 payment to Metro Fiber Internet is scheduled for Dec 22, 2026.', 0, '2026-12-11T08:00:00.000Z');
  insertNotif.run(userId, 'Security', 'Demonstration Security Active', 'Two-factor simulated alerts and login notifications are enabled on your demo profile.', 0, '2026-12-10T12:00:00.000Z');
  insertNotif.run(userId, 'Announcement', 'Preferred Rewards Tier Status', 'You qualify for Preferred Rewards Platinum benefits including a +20% savings rate booster.', 1, '2026-12-01T08:00:00.000Z');

  // Cart items (3 items matching the screenshot's "3" badge on the cart icon!)
  const prods = db.prepare('SELECT id FROM products ORDER BY id ASC LIMIT 3').all() as { id: number }[];
  const insertCart = db.prepare('INSERT INTO cart_items (user_id, product_id, quantity, created_at) VALUES (?, ?, 1, ?)');
  for (const p of prods) {
    insertCart.run(userId, p.id, now);
  }

  // Rewards
  db.prepare(
    `INSERT INTO rewards (user_id, points_balance, tier, next_tier, points_to_next_tier) VALUES (?, ?, ?, ?, ?)`
  ).run(userId, 48250, 'Preferred Rewards Platinum', 'Preferred Rewards Diamond', 11750);

  const insertRewardEvent = db.prepare(
    `INSERT INTO reward_events (user_id, title, points_delta, event_type, occurred_at) VALUES (?, ?, ?, ?, ?)`
  );
  insertRewardEvent.run(userId, 'Premier Visa Dining & Travel Bonus', 2450, 'Bonus', '2026-12-10T21:15:00.000Z');
  insertRewardEvent.run(userId, 'Preferred Rewards Monthly Tier Bonus', 1500, 'Earned', '2026-12-01T08:00:00.000Z');
  insertRewardEvent.run(userId, 'Statement Credit Redemption (Simulated)', -5000, 'Redeemed', '2026-11-20T16:30:00.000Z');
  insertRewardEvent.run(userId, 'Everyday Card Purchase Rewards', 3200, 'Earned', '2026-11-15T11:00:00.000Z');

  // Statements
  const insertStmt = db.prepare(
    `INSERT INTO statements (user_id, account_id, period_label, statement_date, opening_balance, closing_balance, total_credits, total_debits)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertStmt.run(userId, chkId, 'November 2026', '2026-11-30', 10120.00, 10365.30, 5500.00, 5254.70);
  insertStmt.run(userId, savId, 'November 2026', '2026-11-30', 224418.26, 226694.38, 2276.12, 0.00);
  insertStmt.run(userId, ccId, 'November 2026', '2026-11-30', 1840.10, 2366.20, 950.00, 1476.10);
}

export function writeAuditLog(
  actorUserId: number | null,
  actorEmail: string,
  actorRole: string,
  action: string,
  targetType: string,
  targetId: string,
  details: string
): void {
  db.prepare(
    `INSERT INTO audit_logs (actor_user_id, actor_email, actor_role, action, target_type, target_id, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(actorUserId, actorEmail, actorRole, action, targetType, targetId, details, new Date().toISOString());
}
