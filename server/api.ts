import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { db, seedCustomerPortfolio, writeAuditLog } from './db.ts';
import {
  generateRefCode,
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
  verifyPlainPasscodeTimingSafe,
} from './auth.ts';

interface AuthUser {
  id: number;
  email: string;
  username: string;
  fullName: string;
  greetingName: string;
  role: 'customer' | 'admin';
}

interface AuthedRequest extends Request {
  authUser?: AuthUser;
  authTokenHash?: string;
}

function formatUserRow(row: any) {
  return {
    id: row.id,
    email: row.email,
    username: row.username,
    fullName: row.full_name,
    greetingName: row.greeting_name,
    phone: row.phone,
    addressLine: row.address_line,
    city: row.city,
    state: row.state,
    postalCode: row.postal_code,
    role: row.role_name as 'customer' | 'admin',
    membershipTier: row.membership_tier,
    twoFactorEnabled: Boolean(row.two_factor_enabled),
    paperlessStatements: Boolean(row.paperless_statements),
    loginAlerts: Boolean(row.login_alerts),
    notifyTransfers: Boolean(row.notify_transfers),
    notifyBillPay: Boolean(row.notify_bill_pay),
    notifyDeposits: Boolean(row.notify_deposits),
    notifySecurity: Boolean(row.notify_security),
    createdAt: row.created_at,
  };
}

function formatAccountRow(row: any) {
  return {
    id: row.id,
    userId: row.user_id,
    institutionName: row.institution_name,
    accountType: row.account_type,
    nickname: row.nickname,
    maskedNumber: row.masked_number,
    availableBalance: Number(row.available_balance),
    currentBalance: Number(row.current_balance),
    creditLimit: row.credit_limit !== null ? Number(row.credit_limit) : null,
    apyOrApr: row.apy_or_apr,
    status: row.status,
    createdAt: row.created_at,
  };
}

function formatTransactionRow(row: any) {
  return {
    id: row.id,
    accountId: row.account_id,
    accountNickname: row.account_nickname || undefined,
    userId: row.user_id,
    txType: row.tx_type,
    category: row.category,
    merchantOrTitle: row.merchant_or_title,
    description: row.description,
    amount: Number(row.amount),
    direction: row.direction,
    status: row.status,
    balanceAfter: Number(row.balance_after),
    referenceCode: row.reference_code,
    isSimulated: Boolean(row.is_simulated),
    occurredAt: row.occurred_at,
  };
}

function createSessionForUser(userId: number, roleName: 'customer' | 'admin'): string {
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const now = new Date();
  const expires = new Date(now.getTime() + 1000 * 60 * 60 * 12);
  db.prepare(
    `INSERT INTO sessions (token_hash, user_id, role_name, expires_at, created_at) VALUES (?, ?, ?, ?, ?)`
  ).run(tokenHash, userId, roleName, expires.toISOString(), now.toISOString());
  return token;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Invalid session token.' });
    return;
  }
  const tokenHash = hashSessionToken(token);
  const row = db
    .prepare(
      `SELECT s.token_hash, s.expires_at, u.id, u.email, u.username, u.full_name, u.greeting_name, r.name as role_name
       FROM sessions s
       JOIN users u ON s.user_id = u.id
       JOIN roles r ON u.role_id = r.id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as any;

  if (!row) {
    res.status(401).json({ error: 'Your demonstration session has expired. Please sign in again.' });
    return;
  }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }

  req.authUser = {
    id: row.id,
    email: row.email,
    username: row.username,
    fullName: row.full_name,
    greetingName: row.greeting_name,
    role: row.role_name,
  };
  req.authTokenHash = tokenHash;
  next();
}

function requireCustomer(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.authUser.role !== 'customer') {
    res.status(403).json({ error: 'Customer session required for this action.' });
    return;
  }
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Administrator authentication required.' });
    return;
  }
  if (req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'Administrator privileges are required. Customer sessions cannot access admin routes.' });
    return;
  }
  next();
}

function parsePositiveAmount(val: unknown): number | null {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num) || num <= 0) {
    return null;
  }
  return Math.round(num * 100) / 100;
}

function isValidImageDataUri(data: unknown): data is string {
  if (typeof data !== 'string') return false;
  if (!/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(data)) {
    return false;
  }
  // Max ~2.5 MB string length
  return data.length <= 3_500_000;
}

export function createApiRouter(): express.Router {
  const router = express.Router();

  // --- HEALTH ---
  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', simulated: true });
  });

  // --- AUTHENTICATION ---
  router.post('/auth/demo-customer', (_req, res) => {
    const row = db
      .prepare(
        `SELECT u.*, r.name as role_name FROM users u JOIN roles r ON u.role_id = r.id WHERE u.email = ? AND r.name = 'customer'`
      )
      .get('customer@meridiancrest.demo') as any;

    if (!row) {
      res.status(500).json({ error: 'Demo customer profile is unavailable.' });
      return;
    }

    const token = createSessionForUser(row.id, 'customer');
    writeAuditLog(row.id, row.email, 'customer', 'DEMO_CUSTOMER_LOGIN', 'user', String(row.id), 'Signed into simulated customer session');
    res.json({ token, user: formatUserRow(row) });
  });

  router.post('/auth/login', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Please enter both email/username and password.' });
      return;
    }

    const row = db
      .prepare(
        `SELECT u.*, r.name as role_name FROM users u JOIN roles r ON u.role_id = r.id WHERE (LOWER(u.email) = ? OR LOWER(u.username) = ?) AND r.name = 'customer'`
      )
      .get(email, email) as any;

    if (!row) {
      res.status(401).json({ error: 'Invalid demonstration customer credentials.' });
      return;
    }

    if (!row.password_hash) {
      res.status(400).json({
        error: 'This demonstration profile does not have a custom password yet. Use "Continue as Demo Customer" or set one via "Forgot / Set Demo Password".',
      });
      return;
    }

    if (!verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Incorrect password for this demonstration account.' });
      return;
    }

    const token = createSessionForUser(row.id, 'customer');
    writeAuditLog(row.id, row.email, 'customer', 'CUSTOMER_LOGIN', 'user', String(row.id), 'Customer signed in with password');
    res.json({ token, user: formatUserRow(row) });
  });

  router.post('/auth/register', (req, res) => {
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (fullName.length < 2 || fullName.length > 80) {
      res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please provide a valid demonstration email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Demonstration password must be at least 8 characters.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(email);
    if (existing) {
      res.status(409).json({ error: 'An account with that demonstration email already exists.' });
      return;
    }

    const customerRole = db.prepare("SELECT id FROM roles WHERE name = 'customer'").get() as { id: number };
    const username = email.split('@')[0].replace(/[^a-z0-9._-]/g, '') + '.' + Math.floor(100 + Math.random() * 900);
    const firstName = fullName.split(/\s+/)[0] || 'Customer';
    const now = new Date().toISOString();
    const passHash = hashPassword(password);

    const userId = db.transaction(() => {
      const insert = db
        .prepare(
          `INSERT INTO users (
            email, username, full_name, greeting_name, phone, address_line, city, state, postal_code,
            password_hash, role_id, membership_tier, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          email,
          username,
          fullName,
          firstName,
          '(555) 010-2000',
          '100 Demo Boulevard',
          'Austin',
          'TX',
          '78701',
          passHash,
          customerRole.id,
          'Preferred Rewards Member',
          now,
          now
        );
      const newId = Number(insert.lastInsertRowid);
      seedCustomerPortfolio(newId);
      return newId;
    })();

    const row = db
      .prepare(`SELECT u.*, r.name as role_name FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = ?`)
      .get(userId) as any;

    const token = createSessionForUser(userId, 'customer');
    writeAuditLog(userId, email, 'customer', 'CUSTOMER_REGISTER', 'user', String(userId), 'Created new demonstration customer profile');
    res.status(201).json({ token, user: formatUserRow(row) });
  });

  router.post('/auth/request-reset', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email) {
      res.status(400).json({ error: 'Please enter your demonstration email or username.' });
      return;
    }
    const row = db
      .prepare(
        `SELECT u.id, u.email FROM users u JOIN roles r ON u.role_id = r.id WHERE (LOWER(u.email) = ? OR LOWER(u.username) = ?) AND r.name = 'customer'`
      )
      .get(email, email) as { id: number; email: string } | undefined;

    if (!row) {
      res.status(404).json({ error: 'No demonstration customer profile matches that email or username.' });
      return;
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    const now = new Date();
    const expires = new Date(now.getTime() + 15 * 60 * 1000);
    db.prepare(
      `INSERT INTO password_resets (user_id, code, expires_at, used, created_at) VALUES (?, ?, ?, 0, ?)`
    ).run(row.id, code, expires.toISOString(), now.toISOString());

    res.json({
      message: 'Simulated password reset code generated.',
      demoInboxCode: code,
      email: row.email,
    });
  });

  router.post('/auth/reset-password', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!email || !code || newPassword.length < 8) {
      res.status(400).json({ error: 'Valid email, 6-digit code, and new password (min 8 chars) are required.' });
      return;
    }

    const user = db
      .prepare(
        `SELECT u.id, u.email FROM users u JOIN roles r ON u.role_id = r.id WHERE (LOWER(u.email) = ? OR LOWER(u.username) = ?) AND r.name = 'customer'`
      )
      .get(email, email) as { id: number; email: string } | undefined;

    if (!user) {
      res.status(404).json({ error: 'Customer profile not found.' });
      return;
    }

    const resetRow = db
      .prepare(
        `SELECT * FROM password_resets WHERE user_id = ? AND code = ? AND used = 0 ORDER BY id DESC LIMIT 1`
      )
      .get(user.id, code) as any;

    if (!resetRow || new Date(resetRow.expires_at).getTime() < Date.now()) {
      res.status(400).json({ error: 'Invalid or expired simulated reset code.' });
      return;
    }

    const newHash = hashPassword(newPassword);
    db.transaction(() => {
      db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
        newHash,
        new Date().toISOString(),
        user.id
      );
      db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(resetRow.id);
    })();

    writeAuditLog(user.id, user.email, 'customer', 'PASSWORD_RESET', 'user', String(user.id), 'Demonstration password updated via reset flow');
    res.json({ message: 'Demonstration password updated. You can now sign in with your email and new password.' });
  });

  router.get('/auth/admin-status', (_req, res) => {
    const envPass = process.env.ADMIN_DEMO_PASSCODE?.trim();
    const setting = db.prepare("SELECT value FROM system_settings WHERE key = 'admin_password_hash'").get() as
      | { value: string }
      | undefined;
    res.json({
      configured: Boolean(envPass || setting?.value),
      usesEnv: Boolean(envPass),
    });
  });

  router.post('/auth/admin-claim', (req, res) => {
    const envPass = process.env.ADMIN_DEMO_PASSCODE?.trim();
    if (envPass) {
      res.status(403).json({ error: 'Administrator passcode is already configured via environment secrets.' });
      return;
    }
    const existing = db.prepare("SELECT value FROM system_settings WHERE key = 'admin_password_hash'").get();
    if (existing) {
      res.status(403).json({ error: 'Administrator account has already been claimed. Please sign in.' });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 8) {
      res.status(400).json({ error: 'Administrator password must be at least 8 characters.' });
      return;
    }

    const adminRow = db
      .prepare(`SELECT u.*, r.name as role_name FROM users u JOIN roles r ON u.role_id = r.id WHERE r.name = 'admin' LIMIT 1`)
      .get() as any;

    if (!adminRow) {
      res.status(500).json({ error: 'Administrator profile missing.' });
      return;
    }

    const passHash = hashPassword(password);
    db.transaction(() => {
      db.prepare("INSERT INTO system_settings (key, value) VALUES ('admin_password_hash', ?)").run(passHash);
      db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
        passHash,
        new Date().toISOString(),
        adminRow.id
      );
    })();

    const token = createSessionForUser(adminRow.id, 'admin');
    writeAuditLog(adminRow.id, adminRow.email, 'admin', 'ADMIN_CLAIM_SETUP', 'user', String(adminRow.id), 'Initial demonstration administrator password configured');
    res.status(201).json({ token, user: formatUserRow(adminRow) });
  });

  router.post('/auth/admin-login', (req, res) => {
    const identifier = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!identifier || !password) {
      res.status(400).json({ error: 'Administrator email/username and password are required.' });
      return;
    }

    const adminRow = db
      .prepare(
        `SELECT u.*, r.name as role_name FROM users u JOIN roles r ON u.role_id = r.id WHERE r.name = 'admin' AND (LOWER(u.email) = ? OR LOWER(u.username) = ?)`
      )
      .get(identifier, identifier) as any;

    if (!adminRow) {
      res.status(401).json({ error: 'Invalid administrator credentials.' });
      return;
    }

    const envPass = process.env.ADMIN_DEMO_PASSCODE?.trim();
    if (envPass) {
      if (!verifyPlainPasscodeTimingSafe(password, envPass)) {
        res.status(401).json({ error: 'Invalid administrator credentials.' });
        return;
      }
    } else {
      const setting = db.prepare("SELECT value FROM system_settings WHERE key = 'admin_password_hash'").get() as
        | { value: string }
        | undefined;
      if (!setting?.value || !verifyPassword(password, setting.value)) {
        res.status(401).json({ error: 'Invalid administrator credentials.' });
        return;
      }
    }

    const token = createSessionForUser(adminRow.id, 'admin');
    writeAuditLog(adminRow.id, adminRow.email, 'admin', 'ADMIN_LOGIN', 'user', String(adminRow.id), 'Administrator signed into console');
    res.json({ token, user: formatUserRow(adminRow) });
  });

  router.post('/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    if (req.authTokenHash) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.authTokenHash);
    }
    if (req.authUser) {
      writeAuditLog(req.authUser.id, req.authUser.email, req.authUser.role, 'LOGOUT', 'session', String(req.authUser.id), 'User signed out');
    }
    res.json({ ok: true });
  });

  router.get('/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const row = db
      .prepare(`SELECT u.*, r.name as role_name FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = ?`)
      .get(req.authUser!.id) as any;
    if (!row) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    res.json({ user: formatUserRow(row) });
  });

  // --- CUSTOMER ACCOUNTS ---
  router.get('/accounts', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM accounts WHERE user_id = ? ORDER BY id ASC')
      .all(req.authUser!.id) as any[];
    res.json({ accounts: rows.map(formatAccountRow) });
  });

  router.get('/accounts/:id', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const accountId = Number(req.params.id);
    const acc = db
      .prepare('SELECT * FROM accounts WHERE id = ? AND user_id = ?')
      .get(accountId, req.authUser!.id) as any;
    if (!acc) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const txs = db
      .prepare(
        `SELECT t.*, a.nickname as account_nickname
         FROM transactions t
         JOIN accounts a ON t.account_id = a.id
         WHERE t.account_id = ? AND t.user_id = ?
         ORDER BY t.occurred_at DESC, t.id DESC`
      )
      .all(accountId, req.authUser!.id) as any[];

    res.json({
      account: formatAccountRow(acc),
      transactions: txs.map(formatTransactionRow),
    });
  });

  router.post('/accounts/open', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const accountType = typeof req.body?.accountType === 'string' ? req.body.accountType.trim() : '';
    const nickname = typeof req.body?.nickname === 'string' ? req.body.nickname.trim() : '';
    const initialDepositRaw = req.body?.initialDeposit ?? 0;
    const initialDeposit = Number(initialDepositRaw);

    if (!['Checking', 'Savings', 'Credit Card'].includes(accountType)) {
      res.status(400).json({ error: 'Please select a valid account type (Checking, Savings, or Credit Card).' });
      return;
    }
    if (nickname.length < 2 || nickname.length > 60) {
      res.status(400).json({ error: 'Account nickname must be between 2 and 60 characters.' });
      return;
    }
    if (!Number.isFinite(initialDeposit) || initialDeposit < 0 || initialDeposit > 100000) {
      res.status(400).json({ error: 'Initial simulated deposit must be between $0 and $100,000.' });
      return;
    }

    const last4 = String(Math.floor(1000 + Math.random() * 9000));
    const fullNickname = nickname.includes(last4) ? nickname : `${nickname} - ${last4}`;
    const masked = `•••• ${last4}`;
    const now = new Date().toISOString();
    const ref = generateRefCode('APP');

    const apyOrApr =
      accountType === 'Savings' ? '4.15% APY' : accountType === 'Checking' ? '0.45% APY' : '18.99% APR';
    const creditLimit = accountType === 'Credit Card' ? 10000 : null;
    const availBal = accountType === 'Credit Card' ? 10000 : Math.round(initialDeposit * 100) / 100;
    const currBal = accountType === 'Credit Card' ? 0 : Math.round(initialDeposit * 100) / 100;

    const created = db.transaction(() => {
      const accRes = db
        .prepare(
          `INSERT INTO accounts (user_id, institution_name, account_type, nickname, masked_number, available_balance, current_balance, credit_limit, apy_or_apr, status, created_at)
           VALUES (?, 'Meridian Crest Bank', ?, ?, ?, ?, ?, ?, ?, 'Active', ?)`
        )
        .run(req.authUser!.id, accountType, fullNickname, masked, availBal, currBal, creditLimit, apyOrApr, now);
      const newAccountId = Number(accRes.lastInsertRowid);

      db.prepare(
        `INSERT INTO applications (user_id, product_id, product_name, account_type, nickname, initial_deposit, status, reference_code, created_at)
         VALUES (?, NULL, ?, ?, ?, ?, 'Approved (Simulated)', ?, ?)`
      ).run(req.authUser!.id, `Meridian ${accountType}`, accountType, fullNickname, currBal, ref, now);

      if (accountType !== 'Credit Card' && currBal > 0) {
        db.prepare(
          `INSERT INTO transactions (account_id, user_id, tx_type, category, merchant_or_title, description, amount, direction, status, balance_after, reference_code, is_simulated, occurred_at)
           VALUES (?, ?, 'Opening Deposit', 'Deposit', 'Initial Account Funding (Simulated)', 'Simulated opening deposit', ?, 'credit', 'Completed', ?, ?, 1, ?)`
        ).run(newAccountId, req.authUser!.id, currBal, currBal, generateRefCode('TX'), now);
      }

      db.prepare(
        `INSERT INTO notifications (user_id, category, title, message, is_read, created_at)
         VALUES (?, 'Account', 'New Simulated Account Opened', ?, 0, ?)`
      ).run(req.authUser!.id, `Your new simulated ${accountType} account (${fullNickname}) is now active.`, now);

      writeAuditLog(req.authUser!.id, req.authUser!.email, 'customer', 'OPEN_ACCOUNT', 'account', String(newAccountId), `Opened simulated ${accountType}: ${fullNickname}`);
      return db.prepare('SELECT * FROM accounts WHERE id = ?').get(newAccountId);
    })();

    res.status(201).json({
      account: formatAccountRow(created),
      referenceCode: ref,
    });
  });

  // --- TRANSACTIONS ---
  router.get('/transactions', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const accountId = req.query.accountId ? Number(req.query.accountId) : null;
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom.trim() : '';
    const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo.trim() : '';

    let sql = `
      SELECT t.*, a.nickname as account_nickname
      FROM transactions t
      JOIN accounts a ON t.account_id = a.id
      WHERE t.user_id = ?
    `;
    const params: any[] = [req.authUser!.id];

    if (accountId && Number.isFinite(accountId)) {
      sql += ' AND t.account_id = ?';
      params.push(accountId);
    }
    if (dateFrom) {
      sql += ' AND substr(t.occurred_at, 1, 10) >= ?';
      params.push(dateFrom);
    }
    if (dateTo) {
      sql += ' AND substr(t.occurred_at, 1, 10) <= ?';
      params.push(dateTo);
    }
    if (search) {
      sql += ' AND (LOWER(t.merchant_or_title) LIKE ? OR LOWER(t.category) LIKE ? OR LOWER(t.description) LIKE ? OR LOWER(t.reference_code) LIKE ?)';
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }

    sql += ' ORDER BY t.occurred_at DESC, t.id DESC LIMIT 200';
    const rows = db.prepare(sql).all(...params) as any[];
    res.json({ transactions: rows.map(formatTransactionRow) });
  });

  // --- DASHBOARD ---
  router.get('/dashboard', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const accounts = db.prepare('SELECT * FROM accounts WHERE user_id = ? ORDER BY id ASC').all(userId) as any[];
    const txs = db
      .prepare(
        `SELECT t.*, a.nickname as account_nickname
         FROM transactions t
         JOIN accounts a ON t.account_id = a.id
         WHERE t.user_id = ?
         ORDER BY t.occurred_at DESC, t.id DESC`
      )
      .all(userId) as any[];
    const notifications = db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 6')
      .all(userId) as any[];

    let totalAvailableCash = 0;
    let checkingTotal = 0;
    let savingsTotal = 0;
    let creditCardBalance = 0;
    let creditCardLimit = 0;

    for (const acc of accounts) {
      if (acc.account_type === 'Checking') {
        checkingTotal += Number(acc.available_balance);
        totalAvailableCash += Number(acc.available_balance);
      } else if (acc.account_type === 'Savings') {
        savingsTotal += Number(acc.available_balance);
        totalAvailableCash += Number(acc.available_balance);
      } else if (acc.account_type === 'Credit Card') {
        creditCardBalance += Number(acc.current_balance);
        creditCardLimit += Number(acc.credit_limit || 0);
      }
    }

    let monthlySpending = 0;
    let monthlyIncome = 0;
    const categoryTotals: Record<string, number> = {};
    const monthlySeriesMap: Record<string, { month: string; income: number; spending: number }> = {};

    for (const tx of txs) {
      const amt = Number(tx.amount);
      const monthKey = String(tx.occurred_at).slice(0, 7);
      if (!monthlySeriesMap[monthKey]) {
        monthlySeriesMap[monthKey] = { month: monthKey, income: 0, spending: 0 };
      }
      if (tx.direction === 'debit' && tx.category !== 'Transfer') {
        monthlySpending += amt;
        categoryTotals[tx.category] = (categoryTotals[tx.category] || 0) + amt;
        monthlySeriesMap[monthKey].spending += amt;
      } else if (tx.direction === 'credit' && (tx.category === 'Income' || tx.category === 'Interest' || tx.category === 'Deposit')) {
        monthlyIncome += amt;
        monthlySeriesMap[monthKey].income += amt;
      }
    }

    const spendingCategories = Object.entries(categoryTotals)
      .map(([category, total]) => ({ category, total: Math.round(total * 100) / 100 }))
      .sort((a, b) => b.total - a.total);

    const activitySeries = Object.values(monthlySeriesMap)
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-6);

    res.json({
      summary: {
        totalAvailableBalances: Math.round(totalAvailableCash * 100) / 100,
        checkingTotal: Math.round(checkingTotal * 100) / 100,
        savingsTotal: Math.round(savingsTotal * 100) / 100,
        creditCardBalance: Math.round(creditCardBalance * 100) / 100,
        creditCardLimit: Math.round(creditCardLimit * 100) / 100,
        monthlySpending: Math.round(monthlySpending * 100) / 100,
        monthlyIncome: Math.round(monthlyIncome * 100) / 100,
      },
      accounts: accounts.map(formatAccountRow),
      recentTransactions: txs.slice(0, 8).map(formatTransactionRow),
      spendingCategories,
      activitySeries,
      notifications: notifications.map((n) => ({
        id: n.id,
        userId: n.user_id,
        category: n.category,
        title: n.title,
        message: n.message,
        isRead: Boolean(n.is_read),
        createdAt: n.created_at,
      })),
    });
  });

  // --- RECIPIENTS & TRANSFERS ---
  router.get('/recipients', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM recipients WHERE user_id = ? ORDER BY name ASC')
      .all(req.authUser!.id) as any[];
    res.json({
      recipients: rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        name: r.name,
        email: r.email,
        phone: r.phone,
        bankName: r.bank_name,
        accountEnding: r.account_ending,
        isZelleEnrolled: Boolean(r.is_zelle_enrolled),
        createdAt: r.created_at,
      })),
    });
  });

  router.post('/recipients', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const bankName = typeof req.body?.bankName === 'string' ? req.body.bankName.trim() : 'External Demo Bank';

    if (name.length < 2 || name.length > 60) {
      res.status(400).json({ error: 'Recipient name must be between 2 and 60 characters.' });
      return;
    }
    if (!email && !phone) {
      res.status(400).json({ error: 'Please provide a recipient email or mobile number.' });
      return;
    }

    const now = new Date().toISOString();
    const ending = `•••• ${Math.floor(1000 + Math.random() * 9000)}`;
    const insert = db
      .prepare(
        `INSERT INTO recipients (user_id, name, email, phone, bank_name, account_ending, is_zelle_enrolled, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
      )
      .run(req.authUser!.id, name, email || 'not-provided@demo', phone || '(555) 000-0000', bankName || 'External Demo Bank', ending, now);

    const created = db.prepare('SELECT * FROM recipients WHERE id = ?').get(insert.lastInsertRowid) as any;
    res.status(201).json({
      recipient: {
        id: created.id,
        userId: created.user_id,
        name: created.name,
        email: created.email,
        phone: created.phone,
        bankName: created.bank_name,
        accountEnding: created.account_ending,
        isZelleEnrolled: Boolean(created.is_zelle_enrolled),
        createdAt: created.created_at,
      },
    });
  });

  router.delete('/recipients/:id', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const del = db.prepare('DELETE FROM recipients WHERE id = ? AND user_id = ?').run(id, req.authUser!.id);
    if (del.changes === 0) {
      res.status(404).json({ error: 'Recipient not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.get('/transfers', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(
        `SELECT tr.*, sa.nickname as source_name, da.nickname as dest_name, r.name as recip_name
         FROM transfers tr
         JOIN accounts sa ON tr.source_account_id = sa.id
         LEFT JOIN accounts da ON tr.destination_account_id = da.id
         LEFT JOIN recipients r ON tr.recipient_id = r.id
         WHERE tr.user_id = ?
         ORDER BY tr.created_at DESC, tr.id DESC`
      )
      .all(req.authUser!.id) as any[];

    res.json({
      transfers: rows.map((tr) => ({
        id: tr.id,
        userId: tr.user_id,
        sourceAccountId: tr.source_account_id,
        sourceAccountName: tr.source_name,
        destinationAccountId: tr.destination_account_id,
        destinationAccountName: tr.dest_name,
        recipientId: tr.recipient_id,
        recipientName: tr.recip_name,
        transferKind: tr.transfer_kind,
        amount: Number(tr.amount),
        memo: tr.memo,
        status: tr.status,
        referenceCode: tr.reference_code,
        createdAt: tr.created_at,
      })),
    });
  });

  router.post('/transfers', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const transferKind = req.body?.transferKind === 'zelle' ? 'zelle' : 'internal';
    const sourceAccountId = Number(req.body?.sourceAccountId);
    const destinationAccountId = req.body?.destinationAccountId ? Number(req.body.destinationAccountId) : null;
    const recipientId = req.body?.recipientId ? Number(req.body.recipientId) : null;
    const amount = parsePositiveAmount(req.body?.amount);
    const memo = typeof req.body?.memo === 'string' ? req.body.memo.trim().slice(0, 140) : '';

    if (!amount || amount > 250000) {
      res.status(400).json({ error: 'Please enter a valid simulated transfer amount greater than $0.00.' });
      return;
    }

    if (transferKind === 'internal') {
      if (!destinationAccountId) {
        res.status(400).json({ error: 'Please select a destination account.' });
        return;
      }
      if (sourceAccountId === destinationAccountId) {
        res.status(400).json({ error: 'Source and destination accounts cannot be the same.' });
        return;
      }
    } else if (!recipientId) {
      res.status(400).json({ error: 'Please select a Zelle® demonstration recipient.' });
      return;
    }

    try {
      const result = db.transaction(() => {
        const sourceAcc = db
          .prepare('SELECT * FROM accounts WHERE id = ? AND user_id = ?')
          .get(sourceAccountId, req.authUser!.id) as any;
        if (!sourceAcc) {
          throw new Error('Source account not found.');
        }
        if (sourceAcc.status !== 'Active') {
          throw new Error('Source account is not active.');
        }
        if (sourceAcc.account_type === 'Credit Card') {
          throw new Error('Please choose a Checking or Savings account as the transfer source.');
        }
        if (Number(sourceAcc.available_balance) < amount) {
          throw new Error(`Insufficient available balance in ${sourceAcc.nickname}.`);
        }

        const now = new Date().toISOString();
        const ref = generateRefCode('TRF');
        const newSourceAvail = Math.round((Number(sourceAcc.available_balance) - amount) * 100) / 100;
        const newSourceCurr = Math.round((Number(sourceAcc.current_balance) - amount) * 100) / 100;

        db.prepare('UPDATE accounts SET available_balance = ?, current_balance = ? WHERE id = ?').run(
          newSourceAvail,
          newSourceCurr,
          sourceAcc.id
        );

        let destLabel = '';
        if (transferKind === 'internal') {
          const destAcc = db
            .prepare('SELECT * FROM accounts WHERE id = ? AND user_id = ?')
            .get(destinationAccountId, req.authUser!.id) as any;
          if (!destAcc) {
            throw new Error('Destination account not found.');
          }
          destLabel = destAcc.nickname;

          let newDestAvail = Number(destAcc.available_balance);
          let newDestCurr = Number(destAcc.current_balance);
          if (destAcc.account_type === 'Credit Card') {
            newDestCurr = Math.max(0, Math.round((newDestCurr - amount) * 100) / 100);
            const limit = Number(destAcc.credit_limit || 15000);
            newDestAvail = Math.min(limit, Math.round((limit - newDestCurr) * 100) / 100);
          } else {
            newDestAvail = Math.round((newDestAvail + amount) * 100) / 100;
            newDestCurr = Math.round((newDestCurr + amount) * 100) / 100;
          }

          db.prepare('UPDATE accounts SET available_balance = ?, current_balance = ? WHERE id = ?').run(
            newDestAvail,
            newDestCurr,
            destAcc.id
          );

          // Matching debit & credit transactions
          db.prepare(
            `INSERT INTO transactions (account_id, user_id, tx_type, category, merchant_or_title, description, amount, direction, status, balance_after, reference_code, is_simulated, occurred_at)
             VALUES (?, ?, 'Internal Transfer', 'Transfer', ?, ?, ?, 'debit', 'Completed', ?, ?, 1, ?)`
          ).run(
            sourceAcc.id,
            req.authUser!.id,
            `Transfer to ${destAcc.nickname}`,
            memo || 'Simulated internal account transfer',
            amount,
            newSourceAvail,
            ref,
            now
          );

          db.prepare(
            `INSERT INTO transactions (account_id, user_id, tx_type, category, merchant_or_title, description, amount, direction, status, balance_after, reference_code, is_simulated, occurred_at)
             VALUES (?, ?, ?, 'Transfer', ?, ?, ?, 'credit', 'Completed', ?, ?, 1, ?)`
          ).run(
            destAcc.id,
            req.authUser!.id,
            destAcc.account_type === 'Credit Card' ? 'Card Payment' : 'Internal Transfer',
            `Transfer from ${sourceAcc.nickname}`,
            memo || 'Simulated internal account transfer',
            amount,
            destAcc.account_type === 'Credit Card' ? newDestCurr : newDestAvail,
            ref,
            now
          );
        } else {
          const recip = db
            .prepare('SELECT * FROM recipients WHERE id = ? AND user_id = ?')
            .get(recipientId, req.authUser!.id) as any;
          if (!recip) {
            throw new Error('Recipient not found.');
          }
          destLabel = recip.name;

          db.prepare(
            `INSERT INTO transactions (account_id, user_id, tx_type, category, merchant_or_title, description, amount, direction, status, balance_after, reference_code, is_simulated, occurred_at)
             VALUES (?, ?, 'Zelle® Transfer', 'Transfer', ?, ?, ?, 'debit', 'Completed', ?, ?, 1, ?)`
          ).run(
            sourceAcc.id,
            req.authUser!.id,
            `Zelle® to ${recip.name}`,
            memo || 'Simulated Zelle® peer transfer',
            amount,
            newSourceAvail,
            ref,
            now
          );
        }

        const trRes = db
          .prepare(
            `INSERT INTO transfers (user_id, source_account_id, destination_account_id, recipient_id, transfer_kind, amount, memo, status, reference_code, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'Completed (Simulated)', ?, ?)`
          )
          .run(
            req.authUser!.id,
            sourceAcc.id,
            destinationAccountId,
            recipientId,
            transferKind,
            amount,
            memo,
            ref,
            now
          );

        db.prepare(
          `INSERT INTO notifications (user_id, category, title, message, is_read, created_at)
           VALUES (?, 'Transfer', ?, ?, 0, ?)`
        ).run(
          req.authUser!.id,
          transferKind === 'zelle' ? 'Simulated Zelle® Transfer Sent' : 'Simulated Transfer Completed',
          `A simulated transfer of $${amount.toFixed(2)} from ${sourceAcc.nickname} to ${destLabel} completed (${ref}).`,
          now
        );

        writeAuditLog(
          req.authUser!.id,
          req.authUser!.email,
          'customer',
          transferKind === 'zelle' ? 'ZELLE_TRANSFER' : 'INTERNAL_TRANSFER',
          'transfer',
          String(trRes.lastInsertRowid),
          `Simulated $${amount.toFixed(2)} transfer from ${sourceAcc.nickname} to ${destLabel}`
        );

        return {
          id: Number(trRes.lastInsertRowid),
          referenceCode: ref,
          amount,
          sourceName: sourceAcc.nickname,
          destinationName: destLabel,
          transferKind,
          createdAt: now,
        };
      })();

      res.status(201).json({ transfer: result });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Unable to complete simulated transfer.' });
    }
  });

  // --- BILL PAY ---
  router.get('/billers', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const rows = db.prepare('SELECT * FROM billers WHERE user_id = ? ORDER BY name ASC').all(req.authUser!.id) as any[];
    res.json({
      billers: rows.map((b) => ({
        id: b.id,
        userId: b.user_id,
        name: b.name,
        category: b.category,
        accountNumberMasked: b.account_number_masked,
        defaultAmount: Number(b.default_amount),
        autoPayEnabled: Boolean(b.auto_pay_enabled),
        dueDay: Number(b.due_day),
        createdAt: b.created_at,
      })),
    });
  });

  router.post('/billers', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'Utilities';
    const accountEnding = typeof req.body?.accountNumber === 'string' ? req.body.accountNumber.trim().slice(-4) : '';
    const defaultAmount = Number(req.body?.defaultAmount ?? 0);
    const dueDay = Math.min(28, Math.max(1, Number(req.body?.dueDay ?? 15) || 15));
    const autoPayEnabled = Boolean(req.body?.autoPayEnabled);

    if (name.length < 2 || name.length > 60) {
      res.status(400).json({ error: 'Biller name must be between 2 and 60 characters.' });
      return;
    }
    if (!Number.isFinite(defaultAmount) || defaultAmount < 0) {
      res.status(400).json({ error: 'Default amount must be 0 or greater.' });
      return;
    }

    const masked = `•••• ${accountEnding || String(Math.floor(1000 + Math.random() * 9000))}`;
    const now = new Date().toISOString();
    const resInsert = db
      .prepare(
        `INSERT INTO billers (user_id, name, category, account_number_masked, default_amount, auto_pay_enabled, due_day, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(req.authUser!.id, name, category || 'Utilities', masked, Math.round(defaultAmount * 100) / 100, autoPayEnabled ? 1 : 0, dueDay, now);

    const created = db.prepare('SELECT * FROM billers WHERE id = ?').get(resInsert.lastInsertRowid) as any;
    res.status(201).json({
      biller: {
        id: created.id,
        userId: created.user_id,
        name: created.name,
        category: created.category,
        accountNumberMasked: created.account_number_masked,
        defaultAmount: Number(created.default_amount),
        autoPayEnabled: Boolean(created.auto_pay_enabled),
        dueDay: Number(created.due_day),
        createdAt: created.created_at,
      },
    });
  });

  router.put('/billers/:id', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'Utilities';
    const defaultAmount = Number(req.body?.defaultAmount ?? 0);
    const dueDay = Math.min(28, Math.max(1, Number(req.body?.dueDay ?? 15) || 15));
    const autoPayEnabled = Boolean(req.body?.autoPayEnabled);

    if (name.length < 2 || name.length > 60) {
      res.status(400).json({ error: 'Biller name must be between 2 and 60 characters.' });
      return;
    }

    const upd = db
      .prepare(
        `UPDATE billers SET name = ?, category = ?, default_amount = ?, auto_pay_enabled = ?, due_day = ?
         WHERE id = ? AND user_id = ?`
      )
      .run(name, category, Math.round(defaultAmount * 100) / 100, autoPayEnabled ? 1 : 0, dueDay, id, req.authUser!.id);

    if (upd.changes === 0) {
      res.status(404).json({ error: 'Biller not found.' });
      return;
    }
    const updated = db.prepare('SELECT * FROM billers WHERE id = ?').get(id) as any;
    res.json({
      biller: {
        id: updated.id,
        userId: updated.user_id,
        name: updated.name,
        category: updated.category,
        accountNumberMasked: updated.account_number_masked,
        defaultAmount: Number(updated.default_amount),
        autoPayEnabled: Boolean(updated.auto_pay_enabled),
        dueDay: Number(updated.due_day),
        createdAt: updated.created_at,
      },
    });
  });

  router.delete('/billers/:id', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const del = db.prepare('DELETE FROM billers WHERE id = ? AND user_id = ?').run(id, req.authUser!.id);
    if (del.changes === 0) {
      res.status(404).json({ error: 'Biller not found.' });
      return;
    }
    res.json({ ok: true });
  });

  router.get('/bill-payments', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(
        `SELECT bp.*, a.nickname as account_name
         FROM bill_payments bp
         JOIN accounts a ON bp.account_id = a.id
         WHERE bp.user_id = ?
         ORDER BY bp.created_at DESC, bp.id DESC`
      )
      .all(req.authUser!.id) as any[];

    res.json({
      payments: rows.map((p) => ({
        id: p.id,
        userId: p.user_id,
        billerId: p.biller_id,
        billerName: p.biller_name,
        accountId: p.account_id,
        accountName: p.account_name,
        amount: Number(p.amount),
        scheduledDate: p.scheduled_date,
        memo: p.memo,
        status: p.status,
        referenceCode: p.reference_code,
        createdAt: p.created_at,
      })),
    });
  });

  router.post('/bill-payments', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const billerId = Number(req.body?.billerId);
    const accountId = Number(req.body?.accountId);
    const amount = parsePositiveAmount(req.body?.amount);
    const scheduledDate = typeof req.body?.scheduledDate === 'string' ? req.body.scheduledDate.trim() : '';
    const memo = typeof req.body?.memo === 'string' ? req.body.memo.trim().slice(0, 120) : '';

    if (!amount || amount > 100000) {
      res.status(400).json({ error: 'Please enter a valid payment amount greater than $0.00.' });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate)) {
      res.status(400).json({ error: 'Please select a valid payment date.' });
      return;
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const isImmediate = scheduledDate <= todayStr;

    try {
      const payment = db.transaction(() => {
        const biller = db
          .prepare('SELECT * FROM billers WHERE id = ? AND user_id = ?')
          .get(billerId, req.authUser!.id) as any;
        if (!biller) {
          throw new Error('Selected biller not found.');
        }

        const acc = db
          .prepare('SELECT * FROM accounts WHERE id = ? AND user_id = ?')
          .get(accountId, req.authUser!.id) as any;
        if (!acc || acc.status !== 'Active') {
          throw new Error('Selected payment account is unavailable.');
        }
        if (acc.account_type === 'Credit Card') {
          throw new Error('Please choose a Checking or Savings account for Bill Pay.');
        }
        if (Number(acc.available_balance) < amount) {
          throw new Error(`Insufficient funds in ${acc.nickname} for this payment.`);
        }

        const now = new Date().toISOString();
        const ref = generateRefCode('BP');
        const status = isImmediate ? 'Completed' : 'Scheduled';

        if (isImmediate) {
          const newAvail = Math.round((Number(acc.available_balance) - amount) * 100) / 100;
          const newCurr = Math.round((Number(acc.current_balance) - amount) * 100) / 100;
          db.prepare('UPDATE accounts SET available_balance = ?, current_balance = ? WHERE id = ?').run(
            newAvail,
            newCurr,
            acc.id
          );

          db.prepare(
            `INSERT INTO transactions (account_id, user_id, tx_type, category, merchant_or_title, description, amount, direction, status, balance_after, reference_code, is_simulated, occurred_at)
             VALUES (?, ?, 'Bill Payment', ?, ?, ?, ?, 'debit', 'Completed', ?, ?, 1, ?)`
          ).run(
            acc.id,
            req.authUser!.id,
            biller.category,
            biller.name,
            memo || `Simulated bill payment (${biller.account_number_masked})`,
            amount,
            newAvail,
            ref,
            now
          );
        }

        const ins = db
          .prepare(
            `INSERT INTO bill_payments (user_id, biller_id, biller_name, account_id, amount, scheduled_date, memo, status, reference_code, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(req.authUser!.id, biller.id, biller.name, acc.id, amount, scheduledDate, memo, status, ref, now);

        db.prepare(
          `INSERT INTO notifications (user_id, category, title, message, is_read, created_at)
           VALUES (?, 'Payment', ?, ?, 0, ?)`
        ).run(
          req.authUser!.id,
          isImmediate ? 'Simulated Bill Payment Completed' : 'Simulated Bill Payment Scheduled',
          `${biller.name} payment of $${amount.toFixed(2)} from ${acc.nickname} is ${status.toLowerCase()} (${ref}).`,
          now
        );

        writeAuditLog(
          req.authUser!.id,
          req.authUser!.email,
          'customer',
          'BILL_PAYMENT',
          'bill_payment',
          String(ins.lastInsertRowid),
          `Simulated bill payment $${amount.toFixed(2)} to ${biller.name} (${status})`
        );

        return {
          id: Number(ins.lastInsertRowid),
          billerName: biller.name,
          accountName: acc.nickname,
          amount,
          scheduledDate,
          status,
          referenceCode: ref,
        };
      })();

      res.status(201).json({ payment });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Unable to process simulated bill payment.' });
    }
  });

  router.post('/bill-payments/:id/cancel', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const row = db
      .prepare('SELECT * FROM bill_payments WHERE id = ? AND user_id = ?')
      .get(id, req.authUser!.id) as any;

    if (!row) {
      res.status(404).json({ error: 'Payment not found.' });
      return;
    }
    if (row.status !== 'Scheduled') {
      res.status(400).json({ error: 'Only scheduled payments can be cancelled.' });
      return;
    }
    db.prepare("UPDATE bill_payments SET status = 'Cancelled' WHERE id = ?").run(id);
    res.json({ ok: true });
  });

  // --- CHECK DEPOSITS ---
  router.get('/check-deposits', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(
        `SELECT cd.*, a.nickname as account_name
         FROM check_deposits cd
         JOIN accounts a ON cd.account_id = a.id
         WHERE cd.user_id = ?
         ORDER BY cd.created_at DESC, cd.id DESC`
      )
      .all(req.authUser!.id) as any[];

    res.json({
      deposits: rows.map((d) => ({
        id: d.id,
        userId: d.user_id,
        accountId: d.account_id,
        accountName: d.account_name,
        amount: Number(d.amount),
        checkNumber: d.check_number,
        frontImageData: d.front_image_data,
        backImageData: d.back_image_data,
        status: d.status,
        referenceCode: d.reference_code,
        createdAt: d.created_at,
      })),
    });
  });

  router.post('/check-deposits', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const accountId = Number(req.body?.accountId);
    const amount = parsePositiveAmount(req.body?.amount);
    const checkNumber = typeof req.body?.checkNumber === 'string' ? req.body.checkNumber.trim().slice(0, 20) : '';
    const frontImageData = req.body?.frontImageData;
    const backImageData = req.body?.backImageData;

    if (!amount || amount > 50000) {
      res.status(400).json({ error: 'Simulated check deposit amount must be between $0.01 and $50,000.00.' });
      return;
    }
    if (!isValidImageDataUri(frontImageData) || !isValidImageDataUri(backImageData)) {
      res.status(400).json({ error: 'Valid front and back check images (PNG, JPEG, or WebP) are required.' });
      return;
    }

    try {
      const deposit = db.transaction(() => {
        const acc = db
          .prepare('SELECT * FROM accounts WHERE id = ? AND user_id = ?')
          .get(accountId, req.authUser!.id) as any;
        if (!acc || acc.status !== 'Active') {
          throw new Error('Selected deposit account not found.');
        }
        if (acc.account_type === 'Credit Card') {
          throw new Error('Checks can only be deposited into Checking or Savings accounts.');
        }

        const now = new Date().toISOString();
        const ref = generateRefCode('CHK');
        const chkNum = checkNumber || String(Math.floor(1000 + Math.random() * 8999));
        const newAvail = Math.round((Number(acc.available_balance) + amount) * 100) / 100;
        const newCurr = Math.round((Number(acc.current_balance) + amount) * 100) / 100;

        db.prepare('UPDATE accounts SET available_balance = ?, current_balance = ? WHERE id = ?').run(
          newAvail,
          newCurr,
          acc.id
        );

        db.prepare(
          `INSERT INTO transactions (account_id, user_id, tx_type, category, merchant_or_title, description, amount, direction, status, balance_after, reference_code, is_simulated, occurred_at)
           VALUES (?, ?, 'Check Deposit', 'Deposit', ?, 'Simulated mobile check deposit', ?, 'credit', 'Completed', ?, ?, 1, ?)`
        ).run(acc.id, req.authUser!.id, `Mobile Check Deposit #${chkNum}`, amount, newAvail, ref, now);

        const ins = db
          .prepare(
            `INSERT INTO check_deposits (user_id, account_id, amount, check_number, front_image_data, back_image_data, status, reference_code, created_at)
             VALUES (?, ?, ?, ?, ?, ?, 'Completed (Simulated)', ?, ?)`
          )
          .run(req.authUser!.id, acc.id, amount, chkNum, frontImageData, backImageData, ref, now);

        db.prepare(
          `INSERT INTO notifications (user_id, category, title, message, is_read, created_at)
           VALUES (?, 'Deposit', 'Simulated Check Deposit Processed', ?, 0, ?)`
        ).run(
          req.authUser!.id,
          `Your simulated mobile check deposit (#${chkNum}) of $${amount.toFixed(2)} to ${acc.nickname} is complete.`,
          now
        );

        writeAuditLog(
          req.authUser!.id,
          req.authUser!.email,
          'customer',
          'CHECK_DEPOSIT',
          'check_deposit',
          String(ins.lastInsertRowid),
          `Simulated check deposit $${amount.toFixed(2)} into ${acc.nickname}`
        );

        return {
          id: Number(ins.lastInsertRowid),
          accountName: acc.nickname,
          amount,
          checkNumber: chkNum,
          referenceCode: ref,
          status: 'Completed (Simulated)',
          createdAt: now,
        };
      })();

      res.status(201).json({ deposit });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Unable to process simulated check deposit.' });
    }
  });

  // --- NOTIFICATIONS ---
  router.get('/notifications', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC')
      .all(req.authUser!.id) as any[];
    res.json({
      notifications: rows.map((n) => ({
        id: n.id,
        userId: n.user_id,
        category: n.category,
        title: n.title,
        message: n.message,
        isRead: Boolean(n.is_read),
        createdAt: n.created_at,
      })),
    });
  });

  router.post('/notifications/:id/read', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(id, req.authUser!.id);
    res.json({ ok: true });
  });

  router.post('/notifications/read-all', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.authUser!.id);
    res.json({ ok: true });
  });

  router.delete('/notifications/:id', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM notifications WHERE id = ? AND user_id = ?').run(id, req.authUser!.id);
    res.json({ ok: true });
  });

  // --- PRODUCTS & SHOPPING CART ---
  router.get('/products', (_req, res) => {
    const rows = db.prepare('SELECT * FROM products ORDER BY id ASC').all() as any[];
    res.json({
      products: rows.map((p) => ({
        id: p.id,
        category: p.category,
        name: p.name,
        tagline: p.tagline,
        description: p.description,
        benefits: JSON.parse(p.benefits_json),
        features: JSON.parse(p.features_json),
        eligibility: p.eligibility,
        rateLabel: p.rate_label,
        annualFee: p.annual_fee,
        cartPrice: Number(p.cart_price),
        isFeatured: Boolean(p.is_featured),
      })),
    });
  });

  router.get('/cart', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(
        `SELECT ci.id, ci.user_id, ci.product_id, ci.quantity, p.*
         FROM cart_items ci
         JOIN products p ON ci.product_id = p.id
         WHERE ci.user_id = ?
         ORDER BY ci.id ASC`
      )
      .all(req.authUser!.id) as any[];

    res.json({
      items: rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        productId: r.product_id,
        quantity: r.quantity,
        product: {
          id: r.product_id,
          category: r.category,
          name: r.name,
          tagline: r.tagline,
          description: r.description,
          benefits: JSON.parse(r.benefits_json),
          features: JSON.parse(r.features_json),
          eligibility: r.eligibility,
          rateLabel: r.rate_label,
          annualFee: r.annual_fee,
          cartPrice: Number(r.cart_price),
          isFeatured: Boolean(r.is_featured),
        },
      })),
    });
  });

  router.post('/cart', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const productId = Number(req.body?.productId);
    const product = db.prepare('SELECT * FROM products WHERE id = ?').get(productId) as any;
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const existing = db
      .prepare('SELECT * FROM cart_items WHERE user_id = ? AND product_id = ?')
      .get(req.authUser!.id, productId) as any;

    if (existing) {
      db.prepare('UPDATE cart_items SET quantity = quantity + 1 WHERE id = ?').run(existing.id);
    } else {
      db.prepare('INSERT INTO cart_items (user_id, product_id, quantity, created_at) VALUES (?, ?, 1, ?)').run(
        req.authUser!.id,
        productId,
        new Date().toISOString()
      );
    }

    res.status(201).json({ ok: true });
  });

  router.put('/cart/:id', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const quantity = Math.floor(Number(req.body?.quantity));
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > 10) {
      res.status(400).json({ error: 'Quantity must be between 1 and 10.' });
      return;
    }
    db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ? AND user_id = ?').run(quantity, id, req.authUser!.id);
    res.json({ ok: true });
  });

  router.delete('/cart/:id', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM cart_items WHERE id = ? AND user_id = ?').run(id, req.authUser!.id);
    res.json({ ok: true });
  });

  router.post('/cart/checkout', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const items = db
      .prepare(
        `SELECT ci.*, p.name, p.category, p.cart_price
         FROM cart_items ci
         JOIN products p ON ci.product_id = p.id
         WHERE ci.user_id = ?`
      )
      .all(req.authUser!.id) as any[];

    if (items.length === 0) {
      res.status(400).json({ error: 'Your demonstration application cart is empty.' });
      return;
    }

    const now = new Date().toISOString();
    const ref = generateRefCode('CART');
    db.transaction(() => {
      for (const item of items) {
        db.prepare(
          `INSERT INTO applications (user_id, product_id, product_name, account_type, nickname, initial_deposit, status, reference_code, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'Submitted (Simulated)', ?, ?)`
        ).run(
          req.authUser!.id,
          item.product_id,
          item.name,
          item.category,
          `${item.name} (x${item.quantity})`,
          Number(item.cart_price) * Number(item.quantity),
          ref,
          now
        );
      }
      db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(req.authUser!.id);
      db.prepare(
        `INSERT INTO notifications (user_id, category, title, message, is_read, created_at)
         VALUES (?, 'Account', 'Product Applications Submitted (Simulated)', ?, 0, ?)`
      ).run(
        req.authUser!.id,
        `Submitted ${items.length} simulated banking product application(s) under reference ${ref}.`,
        now
      );
      writeAuditLog(
        req.authUser!.id,
        req.authUser!.email,
        'customer',
        'CART_APPLICATION_SUBMIT',
        'application',
        ref,
        `Submitted ${items.length} simulated product applications from cart`
      );
    })();

    res.json({ referenceCode: ref, count: items.length });
  });

  router.post('/products/:id/apply', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const productId = Number(req.params.id);
    const nickname = typeof req.body?.nickname === 'string' ? req.body.nickname.trim() : '';
    const initialDeposit = Number(req.body?.initialDeposit ?? 0);

    const product = db.prepare('SELECT * FROM products WHERE id = ?').get(productId) as any;
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    if (!Number.isFinite(initialDeposit) || initialDeposit < 0 || initialDeposit > 100000) {
      res.status(400).json({ error: 'Initial deposit amount must be between $0 and $100,000.' });
      return;
    }

    const now = new Date().toISOString();
    const ref = generateRefCode('APP');

    db.transaction(() => {
      db.prepare(
        `INSERT INTO applications (user_id, product_id, product_name, account_type, nickname, initial_deposit, status, reference_code, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'Submitted (Simulated)', ?, ?)`
      ).run(req.authUser!.id, product.id, product.name, product.category, nickname || product.name, initialDeposit, ref, now);

      db.prepare(
        `INSERT INTO notifications (user_id, category, title, message, is_read, created_at)
         VALUES (?, 'Account', 'Product Application Received (Simulated)', ?, 0, ?)`
      ).run(
        req.authUser!.id,
        `Your simulated application for ${product.name} was submitted (${ref}).`,
        now
      );
    })();

    res.status(201).json({ referenceCode: ref, productName: product.name });
  });

  // --- REWARDS & STATEMENTS ---
  router.get('/rewards', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const r = db.prepare('SELECT * FROM rewards WHERE user_id = ?').get(req.authUser!.id) as any;
    const events = db
      .prepare('SELECT * FROM reward_events WHERE user_id = ? ORDER BY occurred_at DESC, id DESC')
      .all(req.authUser!.id) as any[];

    const points = r ? Number(r.points_balance) : 0;
    res.json({
      rewards: {
        pointsBalance: points,
        cashValue: Math.round(points) / 100,
        tier: r?.tier || 'Preferred Rewards Platinum',
        nextTier: r?.next_tier || 'Preferred Rewards Diamond',
        pointsToNextTier: r ? Number(r.points_to_next_tier) : 10000,
        benefits: [
          '50%–75% Preferred Rewards points booster on Meridian Visa purchases',
          '+20% interest rate booster on Advantage High-Yield Savings',
          '$0 monthly maintenance fees on eligible checking & savings accounts',
          'Waived fees on simulated outgoing domestic wires and cashier checks',
          'Priority 24/7 digital support desk access',
        ],
        history: events.map((ev) => ({
          id: ev.id,
          userId: ev.user_id,
          title: ev.title,
          pointsDelta: Number(ev.points_delta),
          eventType: ev.event_type,
          occurredAt: ev.occurred_at,
        })),
      },
    });
  });

  router.post('/rewards/redeem', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const pointsToRedeem = Math.floor(Number(req.body?.points));
    const targetAccountId = Number(req.body?.accountId);

    if (!Number.isFinite(pointsToRedeem) || pointsToRedeem < 1000) {
      res.status(400).json({ error: 'Minimum simulated redemption is 1,000 points ($10.00).' });
      return;
    }

    try {
      const result = db.transaction(() => {
        const rewardRow = db.prepare('SELECT * FROM rewards WHERE user_id = ?').get(req.authUser!.id) as any;
        if (!rewardRow || Number(rewardRow.points_balance) < pointsToRedeem) {
          throw new Error('Insufficient Preferred Rewards points balance.');
        }

        const acc = db
          .prepare('SELECT * FROM accounts WHERE id = ? AND user_id = ?')
          .get(targetAccountId, req.authUser!.id) as any;
        if (!acc) {
          throw new Error('Target account not found.');
        }

        const dollarValue = Math.round((pointsToRedeem / 100) * 100) / 100;
        const now = new Date().toISOString();
        const ref = generateRefCode('RWD');

        db.prepare('UPDATE rewards SET points_balance = points_balance - ? WHERE user_id = ?').run(
          pointsToRedeem,
          req.authUser!.id
        );
        db.prepare(
          `INSERT INTO reward_events (user_id, title, points_delta, event_type, occurred_at) VALUES (?, ?, ?, 'Redeemed', ?)`
        ).run(req.authUser!.id, `Cash Redemption to ${acc.nickname}`, -pointsToRedeem, now);

        let newAvail = Number(acc.available_balance);
        let newCurr = Number(acc.current_balance);
        if (acc.account_type === 'Credit Card') {
          newCurr = Math.max(0, Math.round((newCurr - dollarValue) * 100) / 100);
          const limit = Number(acc.credit_limit || 15000);
          newAvail = Math.min(limit, Math.round((limit - newCurr) * 100) / 100);
        } else {
          newAvail = Math.round((newAvail + dollarValue) * 100) / 100;
          newCurr = Math.round((newCurr + dollarValue) * 100) / 100;
        }
        db.prepare('UPDATE accounts SET available_balance = ?, current_balance = ? WHERE id = ?').run(
          newAvail,
          newCurr,
          acc.id
        );

        db.prepare(
          `INSERT INTO transactions (account_id, user_id, tx_type, category, merchant_or_title, description, amount, direction, status, balance_after, reference_code, is_simulated, occurred_at)
           VALUES (?, ?, 'Rewards Redemption', 'Income', 'Preferred Rewards Statement Credit', 'Simulated rewards point redemption', ?, 'credit', 'Completed', ?, ?, 1, ?)`
        ).run(
          acc.id,
          req.authUser!.id,
          dollarValue,
          acc.account_type === 'Credit Card' ? newCurr : newAvail,
          ref,
          now
        );

        return { redeemedPoints: pointsToRedeem, cashValue: dollarValue, referenceCode: ref };
      })();

      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Unable to redeem rewards.' });
    }
  });

  router.get('/statements', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(
        `SELECT s.*, a.nickname as account_nickname, a.masked_number
         FROM statements s
         JOIN accounts a ON s.account_id = a.id
         WHERE s.user_id = ?
         ORDER BY s.statement_date DESC, s.id DESC`
      )
      .all(req.authUser!.id) as any[];

    res.json({
      statements: rows.map((s) => ({
        id: s.id,
        userId: s.user_id,
        accountId: s.account_id,
        accountNickname: s.account_nickname,
        maskedNumber: s.masked_number,
        periodLabel: s.period_label,
        statementDate: s.statement_date,
        openingBalance: Number(s.opening_balance),
        closingBalance: Number(s.closing_balance),
        totalCredits: Number(s.total_credits),
        totalDebits: Number(s.total_debits),
      })),
    });
  });

  // --- PROFILE & SETTINGS ---
  router.put('/profile', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const greetingName = typeof req.body?.greetingName === 'string' ? req.body.greetingName.trim() : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const addressLine = typeof req.body?.addressLine === 'string' ? req.body.addressLine.trim() : '';
    const city = typeof req.body?.city === 'string' ? req.body.city.trim() : '';
    const state = typeof req.body?.state === 'string' ? req.body.state.trim() : '';
    const postalCode = typeof req.body?.postalCode === 'string' ? req.body.postalCode.trim() : '';

    if (fullName.length < 2 || greetingName.length < 1 || !phone || !addressLine || !city || !state || !postalCode) {
      res.status(400).json({ error: 'All profile and contact fields are required.' });
      return;
    }

    db.prepare(
      `UPDATE users SET full_name = ?, greeting_name = ?, phone = ?, address_line = ?, city = ?, state = ?, postal_code = ?, updated_at = ?
       WHERE id = ?`
    ).run(fullName, greetingName, phone, addressLine, city, state, postalCode, new Date().toISOString(), req.authUser!.id);

    const row = db
      .prepare(`SELECT u.*, r.name as role_name FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = ?`)
      .get(req.authUser!.id) as any;

    res.json({ user: formatUserRow(row) });
  });

  router.put('/profile/settings', requireAuth, requireCustomer, (req: AuthedRequest, res) => {
    const twoFactorEnabled = req.body?.twoFactorEnabled !== undefined ? (req.body.twoFactorEnabled ? 1 : 0) : null;
    const paperlessStatements = req.body?.paperlessStatements !== undefined ? (req.body.paperlessStatements ? 1 : 0) : null;
    const loginAlerts = req.body?.loginAlerts !== undefined ? (req.body.loginAlerts ? 1 : 0) : null;
    const notifyTransfers = req.body?.notifyTransfers !== undefined ? (req.body.notifyTransfers ? 1 : 0) : null;
    const notifyBillPay = req.body?.notifyBillPay !== undefined ? (req.body.notifyBillPay ? 1 : 0) : null;
    const notifyDeposits = req.body?.notifyDeposits !== undefined ? (req.body.notifyDeposits ? 1 : 0) : null;
    const notifySecurity = req.body?.notifySecurity !== undefined ? (req.body.notifySecurity ? 1 : 0) : null;

    const current = db.prepare('SELECT * FROM users WHERE id = ?').get(req.authUser!.id) as any;
    if (!current) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    db.prepare(
      `UPDATE users SET
        two_factor_enabled = ?,
        paperless_statements = ?,
        login_alerts = ?,
        notify_transfers = ?,
        notify_bill_pay = ?,
        notify_deposits = ?,
        notify_security = ?,
        updated_at = ?
       WHERE id = ?`
    ).run(
      twoFactorEnabled ?? current.two_factor_enabled,
      paperlessStatements ?? current.paperless_statements,
      loginAlerts ?? current.login_alerts,
      notifyTransfers ?? current.notify_transfers,
      notifyBillPay ?? current.notify_bill_pay,
      notifyDeposits ?? current.notify_deposits,
      notifySecurity ?? current.notify_security,
      new Date().toISOString(),
      req.authUser!.id
    );

    const row = db
      .prepare(`SELECT u.*, r.name as role_name FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = ?`)
      .get(req.authUser!.id) as any;

    res.json({ user: formatUserRow(row) });
  });

  // --- ADMINISTRATOR CONSOLE ROUTES (STRICT RBAC) ---
  router.get('/admin/overview', requireAuth, requireAdmin, (_req, res) => {
    const customerCount = (
      db.prepare("SELECT COUNT(*) as count FROM users u JOIN roles r ON u.role_id = r.id WHERE r.name = 'customer'").get() as {
        count: number;
      }
    ).count;
    const accountCount = (db.prepare('SELECT COUNT(*) as count FROM accounts').get() as { count: number }).count;
    const totalDeposits = (
      db
        .prepare("SELECT COALESCE(SUM(available_balance), 0) as total FROM accounts WHERE account_type IN ('Checking', 'Savings')")
        .get() as { total: number }
    ).total;
    const txCount = (db.prepare('SELECT COUNT(*) as count FROM transactions').get() as { count: number }).count;
    const transferCount = (db.prepare('SELECT COUNT(*) as count FROM transfers').get() as { count: number }).count;
    const paymentCount = (db.prepare('SELECT COUNT(*) as count FROM bill_payments').get() as { count: number }).count;
    const depositCount = (db.prepare('SELECT COUNT(*) as count FROM check_deposits').get() as { count: number }).count;
    const auditCount = (db.prepare('SELECT COUNT(*) as count FROM audit_logs').get() as { count: number }).count;

    res.json({
      stats: {
        customerCount,
        accountCount,
        totalSimulatedDeposits: Math.round(totalDeposits * 100) / 100,
        txCount,
        transferCount,
        paymentCount,
        depositCount,
        auditCount,
      },
    });
  });

  router.get('/admin/customers', requireAuth, requireAdmin, (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    let sql = `
      SELECT u.*, r.name as role_name,
        (SELECT COUNT(*) FROM accounts a WHERE a.user_id = u.id) as account_count,
        (SELECT COALESCE(SUM(a.available_balance), 0) FROM accounts a WHERE a.user_id = u.id AND a.account_type IN ('Checking', 'Savings')) as total_cash
      FROM users u
      JOIN roles r ON u.role_id = r.id
      WHERE r.name = 'customer'
    `;
    const params: any[] = [];
    if (search) {
      sql += ' AND (LOWER(u.full_name) LIKE ? OR LOWER(u.email) LIKE ? OR LOWER(u.username) LIKE ?)';
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    sql += ' ORDER BY u.id ASC';

    const rows = db.prepare(sql).all(...params) as any[];
    res.json({
      customers: rows.map((row) => ({
        ...formatUserRow(row),
        accountCount: Number(row.account_count),
        totalCash: Math.round(Number(row.total_cash) * 100) / 100,
      })),
    });
  });

  router.get('/admin/customers/:id', requireAuth, requireAdmin, (req, res) => {
    const customerId = Number(req.params.id);
    const customer = db
      .prepare(
        `SELECT u.*, r.name as role_name FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = ? AND r.name = 'customer'`
      )
      .get(customerId) as any;
    if (!customer) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }

    const accounts = db.prepare('SELECT * FROM accounts WHERE user_id = ? ORDER BY id ASC').all(customerId) as any[];
    const transactions = db
      .prepare(
        `SELECT t.*, a.nickname as account_nickname
         FROM transactions t
         JOIN accounts a ON t.account_id = a.id
         WHERE t.user_id = ?
         ORDER BY t.occurred_at DESC, t.id DESC LIMIT 50`
      )
      .all(customerId) as any[];

    res.json({
      customer: formatUserRow(customer),
      accounts: accounts.map(formatAccountRow),
      transactions: transactions.map(formatTransactionRow),
    });
  });

  router.post('/admin/accounts', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const userId = Number(req.body?.userId);
    const accountType = typeof req.body?.accountType === 'string' ? req.body.accountType.trim() : '';
    const nickname = typeof req.body?.nickname === 'string' ? req.body.nickname.trim() : '';
    const initialBalance = Number(req.body?.initialBalance ?? 0);

    if (!['Checking', 'Savings', 'Credit Card'].includes(accountType)) {
      res.status(400).json({ error: 'Invalid account type.' });
      return;
    }
    if (nickname.length < 2 || nickname.length > 60) {
      res.status(400).json({ error: 'Nickname must be 2 to 60 characters.' });
      return;
    }
    if (!Number.isFinite(initialBalance) || initialBalance < 0) {
      res.status(400).json({ error: 'Initial balance must be non-negative.' });
      return;
    }

    const customer = db
      .prepare("SELECT u.id, u.email FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = ? AND r.name = 'customer'")
      .get(userId) as { id: number; email: string } | undefined;
    if (!customer) {
      res.status(404).json({ error: 'Target customer not found.' });
      return;
    }

    const last4 = String(Math.floor(1000 + Math.random() * 9000));
    const fullNickname = nickname.includes(last4) ? nickname : `${nickname} - ${last4}`;
    const now = new Date().toISOString();
    const apyOrApr =
      accountType === 'Savings' ? '4.15% APY' : accountType === 'Checking' ? '0.45% APY' : '18.99% APR';
    const creditLimit = accountType === 'Credit Card' ? 15000 : null;
    const avail = accountType === 'Credit Card' ? Math.max(0, 15000 - initialBalance) : initialBalance;

    const acc = db.transaction(() => {
      const ins = db
        .prepare(
          `INSERT INTO accounts (user_id, institution_name, account_type, nickname, masked_number, available_balance, current_balance, credit_limit, apy_or_apr, status, created_at)
           VALUES (?, 'Meridian Crest Bank', ?, ?, ?, ?, ?, ?, ?, 'Active', ?)`
        )
        .run(userId, accountType, fullNickname, `•••• ${last4}`, avail, initialBalance, creditLimit, apyOrApr, now);

      const accId = Number(ins.lastInsertRowid);
      writeAuditLog(
        req.authUser!.id,
        req.authUser!.email,
        'admin',
        'ADMIN_CREATE_ACCOUNT',
        'account',
        String(accId),
        `Created ${accountType} (${fullNickname}) for ${customer.email} with balance $${initialBalance.toFixed(2)}`
      );
      return db.prepare('SELECT * FROM accounts WHERE id = ?').get(accId);
    })();

    res.status(201).json({ account: formatAccountRow(acc) });
  });

  router.put('/admin/accounts/:id/nickname', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const accountId = Number(req.params.id);
    const nickname = typeof req.body?.nickname === 'string' ? req.body.nickname.trim() : '';

    if (nickname.length < 2 || nickname.length > 60) {
      res.status(400).json({ error: 'Account nickname must be 2 to 60 characters.' });
      return;
    }

    const existing = db.prepare('SELECT * FROM accounts WHERE id = ?').get(accountId) as any;
    if (!existing) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    db.transaction(() => {
      db.prepare('UPDATE accounts SET nickname = ? WHERE id = ?').run(nickname, accountId);
      writeAuditLog(
        req.authUser!.id,
        req.authUser!.email,
        'admin',
        'ADMIN_EDIT_NICKNAME',
        'account',
        String(accountId),
        `Renamed account from "${existing.nickname}" to "${nickname}"`
      );
    })();

    const updated = db.prepare('SELECT * FROM accounts WHERE id = ?').get(accountId);
    res.json({ account: formatAccountRow(updated) });
  });

  router.post('/admin/accounts/:id/adjust-balance', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const accountId = Number(req.params.id);
    const adjustmentType = req.body?.adjustmentType === 'debit' ? 'debit' : 'credit';
    const amount = parsePositiveAmount(req.body?.amount);
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

    if (!amount || amount > 500000) {
      res.status(400).json({ error: 'Adjustment amount must be between $0.01 and $500,000.00.' });
      return;
    }
    if (reason.length < 3 || reason.length > 160) {
      res.status(400).json({ error: 'Please provide an administrative adjustment reason (3-160 characters).' });
      return;
    }

    try {
      const updated = db.transaction(() => {
        const acc = db.prepare('SELECT * FROM accounts WHERE id = ?').get(accountId) as any;
        if (!acc) {
          throw new Error('Account not found.');
        }

        let newAvail = Number(acc.available_balance);
        let newCurr = Number(acc.current_balance);

        if (acc.account_type === 'Credit Card') {
          const limit = Number(acc.credit_limit || 15000);
          if (adjustmentType === 'credit') {
            newCurr = Math.max(0, Math.round((newCurr - amount) * 100) / 100);
          } else {
            newCurr = Math.round((newCurr + amount) * 100) / 100;
          }
          newAvail = Math.max(0, Math.round((limit - newCurr) * 100) / 100);
        } else {
          if (adjustmentType === 'credit') {
            newAvail = Math.round((newAvail + amount) * 100) / 100;
            newCurr = Math.round((newCurr + amount) * 100) / 100;
          } else {
            if (newAvail < amount) {
              throw new Error('Cannot debit more than current available balance.');
            }
            newAvail = Math.round((newAvail - amount) * 100) / 100;
            newCurr = Math.round((newCurr - amount) * 100) / 100;
          }
        }

        const now = new Date().toISOString();
        const ref = generateRefCode('ADM');

        db.prepare('UPDATE accounts SET available_balance = ?, current_balance = ? WHERE id = ?').run(
          newAvail,
          newCurr,
          accountId
        );

        db.prepare(
          `INSERT INTO transactions (account_id, user_id, tx_type, category, merchant_or_title, description, amount, direction, status, balance_after, reference_code, is_simulated, occurred_at)
           VALUES (?, ?, 'Admin Adjustment', 'Adjustment', ?, ?, ?, ?, 'Completed', ?, ?, 1, ?)`
        ).run(
          accountId,
          acc.user_id,
          `Administrative ${adjustmentType === 'credit' ? 'Credit' : 'Debit'}`,
          `Admin Note: ${reason}`,
          amount,
          adjustmentType,
          acc.account_type === 'Credit Card' ? newCurr : newAvail,
          ref,
          now
        );

        db.prepare(
          `INSERT INTO notifications (user_id, category, title, message, is_read, created_at)
           VALUES (?, 'Account', 'Simulated Balance Adjusted by Admin', ?, 0, ?)`
        ).run(
          acc.user_id,
          `An administrator applied a simulated ${adjustmentType} of $${amount.toFixed(2)} on ${acc.nickname}: ${reason}`,
          now
        );

        writeAuditLog(
          req.authUser!.id,
          req.authUser!.email,
          'admin',
          'ADMIN_BALANCE_ADJUST',
          'account',
          String(accountId),
          `Applied simulated ${adjustmentType} of $${amount.toFixed(2)} to ${acc.nickname}. Reason: ${reason}`
        );

        return db.prepare('SELECT * FROM accounts WHERE id = ?').get(accountId);
      })();

      res.json({ account: formatAccountRow(updated) });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Unable to adjust account balance.' });
    }
  });

  router.get('/admin/activity', requireAuth, requireAdmin, (_req, res) => {
    const transactions = db
      .prepare(
        `SELECT t.*, a.nickname as account_nickname, u.email as user_email
         FROM transactions t
         JOIN accounts a ON t.account_id = a.id
         JOIN users u ON t.user_id = u.id
         ORDER BY t.occurred_at DESC, t.id DESC LIMIT 80`
      )
      .all() as any[];

    const transfers = db
      .prepare(
        `SELECT tr.*, sa.nickname as source_name, da.nickname as dest_name, r.name as recip_name, u.email as user_email
         FROM transfers tr
         JOIN accounts sa ON tr.source_account_id = sa.id
         JOIN users u ON tr.user_id = u.id
         LEFT JOIN accounts da ON tr.destination_account_id = da.id
         LEFT JOIN recipients r ON tr.recipient_id = r.id
         ORDER BY tr.created_at DESC, tr.id DESC LIMIT 50`
      )
      .all() as any[];

    const payments = db
      .prepare(
        `SELECT bp.*, a.nickname as account_name, u.email as user_email
         FROM bill_payments bp
         JOIN accounts a ON bp.account_id = a.id
         JOIN users u ON bp.user_id = u.id
         ORDER BY bp.created_at DESC, bp.id DESC LIMIT 50`
      )
      .all() as any[];

    const deposits = db
      .prepare(
        `SELECT cd.id, cd.user_id, cd.account_id, cd.amount, cd.check_number, cd.status, cd.reference_code, cd.created_at,
                a.nickname as account_name, u.email as user_email
         FROM check_deposits cd
         JOIN accounts a ON cd.account_id = a.id
         JOIN users u ON cd.user_id = u.id
         ORDER BY cd.created_at DESC, cd.id DESC LIMIT 50`
      )
      .all() as any[];

    const accounts = db
      .prepare(
        `SELECT a.*, u.full_name as owner_name, u.email as owner_email
         FROM accounts a
         JOIN users u ON a.user_id = u.id
         ORDER BY a.id ASC`
      )
      .all() as any[];

    res.json({
      transactions: transactions.map((t) => ({ ...formatTransactionRow(t), userEmail: t.user_email })),
      transfers: transfers.map((tr) => ({
        id: tr.id,
        userEmail: tr.user_email,
        sourceAccountName: tr.source_name,
        destinationAccountName: tr.dest_name,
        recipientName: tr.recip_name,
        transferKind: tr.transfer_kind,
        amount: Number(tr.amount),
        memo: tr.memo,
        status: tr.status,
        referenceCode: tr.reference_code,
        createdAt: tr.created_at,
      })),
      payments: payments.map((p) => ({
        id: p.id,
        userEmail: p.user_email,
        billerName: p.biller_name,
        accountName: p.account_name,
        amount: Number(p.amount),
        scheduledDate: p.scheduled_date,
        status: p.status,
        referenceCode: p.reference_code,
        createdAt: p.created_at,
      })),
      deposits: deposits.map((d) => ({
        id: d.id,
        userEmail: d.user_email,
        accountName: d.account_name,
        amount: Number(d.amount),
        checkNumber: d.check_number,
        status: d.status,
        referenceCode: d.reference_code,
        createdAt: d.created_at,
      })),
      accounts: accounts.map((a) => ({
        ...formatAccountRow(a),
        ownerName: a.owner_name,
        ownerEmail: a.owner_email,
      })),
    });
  });

  router.post('/admin/notifications', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const userId = req.body?.userId ? Number(req.body.userId) : null;
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'Announcement';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

    if (title.length < 3 || message.length < 5) {
      res.status(400).json({ error: 'Notification title and message are required.' });
      return;
    }

    const now = new Date().toISOString();
    let targets: { id: number; email: string }[] = [];
    if (userId) {
      const u = db
        .prepare("SELECT u.id, u.email FROM users u JOIN roles r ON u.role_id = r.id WHERE u.id = ? AND r.name = 'customer'")
        .get(userId) as { id: number; email: string } | undefined;
      if (!u) {
        res.status(404).json({ error: 'Customer not found.' });
        return;
      }
      targets = [u];
    } else {
      targets = db
        .prepare("SELECT u.id, u.email FROM users u JOIN roles r ON u.role_id = r.id WHERE r.name = 'customer'")
        .all() as { id: number; email: string }[];
    }

    db.transaction(() => {
      for (const target of targets) {
        db.prepare(
          `INSERT INTO notifications (user_id, category, title, message, is_read, created_at)
           VALUES (?, ?, ?, ?, 0, ?)`
        ).run(target.id, category, title, message, now);
      }
      writeAuditLog(
        req.authUser!.id,
        req.authUser!.email,
        'admin',
        'ADMIN_SEND_NOTIFICATION',
        'notification',
        userId ? String(userId) : 'all_customers',
        `Dispatched "${title}" (${category}) to ${targets.length} customer(s)`
      );
    })();

    res.status(201).json({ sentCount: targets.length });
  });

  router.get('/admin/audit-logs', requireAuth, requireAdmin, (_req, res) => {
    const rows = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 150').all() as any[];
    res.json({
      logs: rows.map((l) => ({
        id: l.id,
        actorUserId: l.actor_user_id,
        actorEmail: l.actor_email,
        actorRole: l.actor_role,
        action: l.action,
        targetType: l.target_type,
        targetId: l.target_id,
        details: l.details,
        createdAt: l.created_at,
      })),
    });
  });

  return router;
}
