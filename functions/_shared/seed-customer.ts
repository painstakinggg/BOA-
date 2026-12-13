import { all, first, run, type Env } from "./d1";
import { generateRefCode } from "./crypto";

async function insertId(env: Env, sql: string, values: unknown[]): Promise<number> {
  const row = await first<{ id: number }>(env.DB, sql, values);
  if (!row || !Number.isSafeInteger(Number(row.id))) throw new Error("Portfolio record could not be created.");
  return Number(row.id);
}

export async function seedCustomerPortfolio(env: Env, userId: number): Promise<void> {
  const now = new Date().toISOString();
  const accountInsert = `INSERT INTO accounts
    (user_id, institution_name, account_type, nickname, masked_number, available_balance,
     current_balance, credit_limit, apy_or_apr, status, created_at)
    VALUES (?, 'Meridian Commercial Bank', ?, ?, ?, ?, ?, ?, ?, 'Active', ?)
    RETURNING id`;

  const ccId = await insertId(env, accountInsert, [
    userId, "Credit Card", "Credit Card Visa - 6788", "•••• 6788",
    12534.22, 2465.78, 15000, "18.99% APR", now,
  ]);
  const savId = await insertId(env, accountInsert, [
    userId, "Savings", "Advantage Savings - 2388", "•••• 2388",
    227476.78, 227476.78, null, "4.15% APY", now,
  ]);
  const chkId = await insertId(env, accountInsert, [
    userId, "Checking", "Advantage Checking - 4102", "•••• 4102",
    14820.45, 14965.45, null, "0.45% APY", now,
  ]);

  const transactions = [
    [chkId, "Direct Deposit", "Income", "Pacific Horizon Tech Payroll", "Simulated bi-weekly payroll direct deposit", 4850, "credit", "Completed", 14820.45, "2026-12-11T09:15:00.000Z"],
    [chkId, "Bill Payment", "Utilities", "Bay Area Electric & Gas", "Monthly simulated utility payment", 184.55, "debit", "Completed", 9970.45, "2026-12-09T14:22:00.000Z"],
    [chkId, "Debit Purchase", "Groceries", "Harbor Market Organics", "Grocery purchase (simulated)", 142.3, "debit", "Completed", 10155, "2026-12-07T17:40:00.000Z"],
    [chkId, "Zelle® Transfer", "Transfer", "Zelle® to Maya Lin", "Dinner split (simulated)", 68, "debit", "Completed", 10297.3, "2026-12-05T20:10:00.000Z"],
    [chkId, "Check Deposit", "Deposit", "Mobile Check Deposit #1042", "Simulated mobile check deposit", 650, "credit", "Completed", 10365.3, "2026-12-02T11:05:00.000Z"],
    [chkId, "Debit Purchase", "Subscriptions", "CloudStream Media", "Monthly streaming plan (simulated)", 19.99, "debit", "Pending", 14800.46, "2026-12-12T08:00:00.000Z"],
    [savId, "Interest Credit", "Interest", "Monthly Preferred Rewards Interest", "Simulated 4.15% APY monthly dividend", 782.4, "credit", "Completed", 227476.78, "2026-12-01T08:00:00.000Z"],
    [savId, "Internal Transfer", "Transfer", "Auto-Save from Checking •••• 4102", "Recurring simulated savings transfer", 1500, "credit", "Completed", 226694.38, "2026-11-28T09:00:00.000Z"],
    [savId, "Interest Credit", "Interest", "November Preferred Rewards Interest", "Simulated monthly APY credit", 776.12, "credit", "Completed", 225194.38, "2026-11-01T08:00:00.000Z"],
    [ccId, "Card Purchase", "Dining", "Bistro Clementine", "Restaurant dining charge (simulated)", 118.4, "debit", "Completed", 2465.78, "2026-12-10T21:14:00.000Z"],
    [ccId, "Card Purchase", "Travel", "Cascadia Airlines", "Flight booking (simulated)", 642, "debit", "Completed", 2347.38, "2026-12-06T13:30:00.000Z"],
    [ccId, "Card Purchase", "Shopping", "Nordic Home Goods", "Household furnishings (simulated)", 289.18, "debit", "Completed", 1705.38, "2026-12-04T16:45:00.000Z"],
    [ccId, "Card Payment", "Payment", "Payment from Checking •••• 4102", "Thank you - simulated card payment", 950, "credit", "Completed", 1416.2, "2026-12-01T10:00:00.000Z"],
    [ccId, "Card Purchase", "Transit", "Metro City Transit Pass", "Monthly commuter pass (simulated)", 96, "debit", "Completed", 2366.2, "2026-11-29T07:50:00.000Z"],
  ] as const;
  for (const tx of transactions) {
    await run(env.DB,
      `INSERT INTO transactions
       (account_id, user_id, tx_type, category, merchant_or_title, description, amount, direction,
        status, balance_after, reference_code, is_simulated, occurred_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      [tx[0], userId, tx[1], tx[2], tx[3], tx[4], tx[5], tx[6], tx[7], tx[8], generateRefCode("TX"), tx[9]],
    );
  }

  const recipients = [
    ["Maya Lin", "maya.lin@example.demo", "(555) 390-1122", "Pacific Federal Demo", "•••• 8812"],
    ["Marcus Vance", "m.vance@example.demo", "(555) 742-9088", "Meridian Commercial Bank", "•••• 3304"],
    ["Claire Sterling", "claire.s@example.demo", "(555) 602-4519", "Summit Credit Union Demo", "•••• 1940"],
  ] as const;
  for (const recipient of recipients) {
    await run(env.DB,
      `INSERT INTO recipients (user_id, name, email, phone, bank_name, account_ending, is_zelle_enrolled, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
      [userId, ...recipient, now],
    );
  }

  const billers = [
    ["Bay Area Electric & Gas", "Utilities", "•••• 7741", 184.55, 1, 18],
    ["Metro Fiber Internet", "Internet & Cable", "•••• 2094", 79.99, 1, 22],
    ["Harbor Residential HOA", "Housing", "•••• 5502", 425, 0, 1],
  ] as const;
  const billerIds: number[] = [];
  for (const biller of billers) {
    billerIds.push(await insertId(env,
      `INSERT INTO billers
       (user_id, name, category, account_number_masked, default_amount, auto_pay_enabled, due_day, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      [userId, ...biller, now],
    ));
  }

  const payments = [
    [billerIds[0], "Bay Area Electric & Gas", chkId, 184.55, "2026-12-09", "December Electric Bill", "Completed", "2026-12-09T14:22:00.000Z"],
    [billerIds[1], "Metro Fiber Internet", chkId, 79.99, "2026-12-22", "Auto-Pay Fiber Service", "Scheduled", "2026-12-11T08:00:00.000Z"],
    [billerIds[2], "Harbor Residential HOA", chkId, 425, "2026-11-28", "Cancelled duplicate schedule", "Cancelled", "2026-11-25T15:10:00.000Z"],
  ] as const;
  for (const payment of payments) {
    await run(env.DB,
      `INSERT INTO bill_payments
       (user_id, biller_id, biller_name, account_id, amount, scheduled_date, memo, status, reference_code, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [userId, ...payment.slice(0, 7), generateRefCode("BP"), payment[7]],
    );
  }

  const notifications = [
    ["Account", "Direct Deposit Received", "A simulated direct deposit of $4,850.00 posted to Advantage Checking - 4102.", 0, "2026-12-11T09:15:00.000Z"],
    ["Payment", "Scheduled Bill Payment Reminder", "Your simulated $79.99 payment to Metro Fiber Internet is scheduled for Dec 22, 2026.", 0, "2026-12-11T08:00:00.000Z"],
    ["Security", "Demonstration Security Active", "Two-factor simulated alerts and login notifications are enabled on your demo profile.", 0, "2026-12-10T12:00:00.000Z"],
    ["Announcement", "Preferred Rewards Tier Status", "You qualify for Preferred Rewards Platinum benefits including a +20% savings rate booster.", 1, "2026-12-01T08:00:00.000Z"],
  ] as const;
  for (const notification of notifications) {
    await run(env.DB,
      `INSERT INTO notifications (user_id, category, title, message, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [userId, ...notification],
    );
  }

  const products = await all<{ id: number }>(env.DB, "SELECT id FROM products ORDER BY id ASC LIMIT 3");
  for (const product of products) {
    await run(env.DB,
      "INSERT INTO cart_items (user_id, product_id, quantity, created_at) VALUES (?, ?, 1, ?)",
      [userId, product.id, now],
    );
  }

  await run(env.DB,
    `INSERT INTO rewards (user_id, points_balance, tier, next_tier, points_to_next_tier)
     VALUES (?, ?, ?, ?, ?)`,
    [userId, 48250, "Preferred Rewards Platinum", "Preferred Rewards Diamond", 11750],
  );
  const rewardEvents = [
    ["Premier Visa Dining & Travel Bonus", 2450, "Bonus", "2026-12-10T21:15:00.000Z"],
    ["Preferred Rewards Monthly Tier Bonus", 1500, "Earned", "2026-12-01T08:00:00.000Z"],
    ["Statement Credit Redemption (Simulated)", -5000, "Redeemed", "2026-11-20T16:30:00.000Z"],
    ["Everyday Card Purchase Rewards", 3200, "Earned", "2026-11-15T11:00:00.000Z"],
  ] as const;
  for (const event of rewardEvents) {
    await run(env.DB,
      `INSERT INTO reward_events (user_id, title, points_delta, event_type, occurred_at)
       VALUES (?, ?, ?, ?, ?)`,
      [userId, ...event],
    );
  }

  const statements = [
    [chkId, "November 2026", "2026-11-30", 10120, 10365.3, 5500, 5254.7],
    [savId, "November 2026", "2026-11-30", 224418.26, 226694.38, 2276.12, 0],
    [ccId, "November 2026", "2026-11-30", 1840.1, 2366.2, 950, 1476.1],
  ] as const;
  for (const statement of statements) {
    await run(env.DB,
      `INSERT INTO statements
       (user_id, account_id, period_label, statement_date, opening_balance, closing_balance, total_credits, total_debits)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [userId, ...statement],
    );
  }
}
