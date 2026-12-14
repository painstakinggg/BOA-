-- Seed the reference records required by the demo API on a fresh D1 database.
-- This migration is intended to run once, immediately after 0001_initial_schema.sql.

INSERT INTO roles (id, name, description) VALUES
  (1, 'customer', 'Standard simulated retail banking customer'),
  (2, 'admin', 'Simulated banking operations administrator');

INSERT INTO products
  (id, category, name, tagline, description, benefits_json, features_json, eligibility, rate_label, annual_fee, cart_price, is_featured)
VALUES
  (1, 'Checking', 'Meridian Advantage Checking', 'Everyday checking built for effortless digital banking',
   'A flexible simulated checking account with instant internal transfers, Zelle-style recipient payments, mobile check deposits, and zero minimum balance stress.',
   '["No monthly maintenance fee with qualifying balance or direct deposit","Free simulated ATM access across 16,000+ partner locations","Instant mobile check deposit preview and tracking","Preferred Rewards tier balance multiplier eligibility"]',
   '["Overdraft Balance Protection alerts","Real-time simulated transaction notifications","Paperless monthly statements","24/7 digital card lock controls"]',
   'Available to all US demonstration profiles aged 18+.', '0.45% APY', '$0/mo (waivable)', 0, 1),
  (2, 'Savings', 'Advantage High-Yield Savings', 'Grow reserves faster with tiered Preferred Rewards rates',
   'Our signature simulated savings vehicle pairing competitive variable APY with instant liquidity to your Advantage Checking account.',
   '["4.15% APY on balances above $10,000","Up to 20% interest rate booster for Preferred Rewards members","Automatic round-up and recurring savings rules","Simulated FDIC-style coverage up to $250,000"]',
   '["Same-day internal transfer settlement","Goal-based sub-tracking","Monthly compound interest statements"]',
   'Open with $100 simulated initial deposit.', '4.15% APY', '$0', 25, 1),
  (3, 'Credit Cards', 'Meridian Premier Visa® Card', 'Unlimited 2% cash rewards on every everyday purchase',
   'A versatile Visa credit card built for travel, dining, and daily purchases with transparent balance tracking and zero foreign transaction fees.',
   '["Unlimited 2% cash back on all eligible purchases","3% bonus back on dining and travel categories","Up to 75% Preferred Rewards points boost","Zero simulated foreign transaction fees"]',
   '["Instant card freeze/unfreeze","EMV contactless tap-to-pay ready","Real-time spending category analytics"]',
   'Subject to simulated credit profile review (680+ recommended).', '18.99% Variable APR', '$0 Annual Fee', 0, 1),
  (4, 'CDs', '12-Month Fixed Term Certificate of Deposit', 'Lock in a guaranteed simulated yield for 12 months',
   'Protect principal from rate fluctuations with a fixed 12-month maturity term and predictable monthly or maturity interest payouts.',
   '["4.85% APY locked for full 12-month term","No market volatility exposure","Automatic renewal grace window of 10 days"]',
   '["Minimum $1,000 simulated opening deposit","Flexible interest disbursement schedule","Dedicated maturity reminders"]',
   'Available to existing Meridian Commercial checking or savings holders.', '4.85% APY', '$0', 1000, 0),
  (5, 'Wealth & Loans', 'Identity & Credit Shield Plus', 'Comprehensive dark-web, credit bureau, and wire alert suite',
   'An optional simulated protection package adding proactive credit score monitoring, instant wire threshold verification, and document vaulting.',
   '["Three-bureau simulated score change alerts","Real-time high-value transfer confirmation prompts","Encrypted digital statement archive"]',
   '["Monthly simulated credit health report","Lost wallet rapid card replacement workflow","Dedicated priority support queue"]',
   'Open to all active Meridian Commercial Bank demonstration customers.', 'Flat Monthly Plan', '$12.00 / mo', 12, 0),
  (6, 'Wealth & Loans', 'Meridian Travel & Concierge Pass', 'Airport lounge access and travel protection add-on',
   'Pair with any Meridian Premier Visa or Checking account for worldwide lounge passes, rental collision waivers, and priority travel support.',
   '["6 complimentary global lounge visits per year","Trip delay and baggage protection coverage","Zero-fee foreign currency exchange guidance"]',
   '["Digital QR lounge membership card","Instant travel notice registration","24/7 travel disruption concierge"]',
   'Available for Premier Visa and Preferred Rewards members.', 'Annual Add-On', '$49.00 / yr', 49, 0);

INSERT INTO users
  (id, email, username, full_name, greeting_name, phone, address_line, city, state, postal_code,
   password_hash, role_id, membership_tier, created_at, updated_at)
VALUES
  (1, 'customer@meridiancommercial.demo', 'demo.customer', 'Jordan Mercer', 'Customer',
   '(555) 234-8910', '450 Market Street, Suite 1200', 'San Francisco', 'CA', '94105',
   NULL, 1, 'Preferred Rewards Member', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z'),
  (2, 'admin@meridiancommercial.demo', 'bank.admin', 'Operations Administrator', 'Admin',
   '(555) 100-0001', '100 Meridian Plaza, Floor 14', 'San Francisco', 'CA', '94105',
   NULL, 2, 'Administrator', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z');

INSERT INTO accounts
  (id, user_id, institution_name, account_type, nickname, masked_number, available_balance, current_balance, credit_limit, apy_or_apr, status, created_at)
VALUES
  (1, 1, 'Meridian Commercial Bank', 'Credit Card', 'Credit Card Visa - 6788', '•••• 6788', 12534.22, 2465.78, 15000, '18.99% APR', 'Active', '2026-12-01T00:00:00.000Z'),
  (2, 1, 'Meridian Commercial Bank', 'Savings', 'Advantage Savings - 2388', '•••• 2388', 227476.78, 227476.78, NULL, '4.15% APY', 'Active', '2026-12-01T00:00:00.000Z'),
  (3, 1, 'Meridian Commercial Bank', 'Checking', 'Advantage Checking - 4102', '•••• 4102', 14820.45, 14965.45, NULL, '0.45% APY', 'Active', '2026-12-01T00:00:00.000Z');

INSERT INTO transactions
  (account_id, user_id, tx_type, category, merchant_or_title, description, amount, direction, status, balance_after, reference_code, is_simulated, occurred_at)
VALUES
  (3, 1, 'Direct Deposit', 'Income', 'Pacific Horizon Tech Payroll', 'Simulated bi-weekly payroll direct deposit', 4850, 'credit', 'Completed', 14820.45, 'TX-SEED-0001', 1, '2026-12-11T09:15:00.000Z'),
  (3, 1, 'Bill Payment', 'Utilities', 'Bay Area Electric & Gas', 'Monthly simulated utility payment', 184.55, 'debit', 'Completed', 9970.45, 'TX-SEED-0002', 1, '2026-12-09T14:22:00.000Z'),
  (3, 1, 'Debit Purchase', 'Groceries', 'Harbor Market Organics', 'Grocery purchase (simulated)', 142.30, 'debit', 'Completed', 10155, 'TX-SEED-0003', 1, '2026-12-07T17:40:00.000Z'),
  (3, 1, 'Zelle® Transfer', 'Transfer', 'Zelle® to Maya Lin', 'Dinner split (simulated)', 68, 'debit', 'Completed', 10297.30, 'TX-SEED-0004', 1, '2026-12-05T20:10:00.000Z'),
  (3, 1, 'Check Deposit', 'Deposit', 'Mobile Check Deposit #1042', 'Simulated mobile check deposit', 650, 'credit', 'Completed', 10365.30, 'TX-SEED-0005', 1, '2026-12-02T11:05:00.000Z'),
  (3, 1, 'Debit Purchase', 'Subscriptions', 'CloudStream Media', 'Monthly streaming plan (simulated)', 19.99, 'debit', 'Pending', 14800.46, 'TX-SEED-0006', 1, '2026-12-12T08:00:00.000Z'),
  (2, 1, 'Interest Credit', 'Interest', 'Monthly Preferred Rewards Interest', 'Simulated 4.15% APY monthly dividend', 782.40, 'credit', 'Completed', 227476.78, 'TX-SEED-0007', 1, '2026-12-01T08:00:00.000Z'),
  (2, 1, 'Internal Transfer', 'Transfer', 'Auto-Save from Checking •••• 4102', 'Recurring simulated savings transfer', 1500, 'credit', 'Completed', 226694.38, 'TX-SEED-0008', 1, '2026-11-28T09:00:00.000Z'),
  (2, 1, 'Interest Credit', 'Interest', 'November Preferred Rewards Interest', 'Simulated monthly APY credit', 776.12, 'credit', 'Completed', 225194.38, 'TX-SEED-0009', 1, '2026-11-01T08:00:00.000Z'),
  (1, 1, 'Card Purchase', 'Dining', 'Bistro Clementine', 'Restaurant dining charge (simulated)', 118.40, 'debit', 'Completed', 2465.78, 'TX-SEED-0010', 1, '2026-12-10T21:14:00.000Z'),
  (1, 1, 'Card Purchase', 'Travel', 'Cascadia Airlines', 'Flight booking (simulated)', 642, 'debit', 'Completed', 2347.38, 'TX-SEED-0011', 1, '2026-12-06T13:30:00.000Z'),
  (1, 1, 'Card Purchase', 'Shopping', 'Nordic Home Goods', 'Household furnishings (simulated)', 289.18, 'debit', 'Completed', 1705.38, 'TX-SEED-0012', 1, '2026-12-04T16:45:00.000Z'),
  (1, 1, 'Card Payment', 'Payment', 'Payment from Checking •••• 4102', 'Thank you - simulated card payment', 950, 'credit', 'Completed', 1416.20, 'TX-SEED-0013', 1, '2026-12-01T10:00:00.000Z'),
  (1, 1, 'Card Purchase', 'Transit', 'Metro City Transit Pass', 'Monthly commuter pass (simulated)', 96, 'debit', 'Completed', 2366.20, 'TX-SEED-0014', 1, '2026-11-29T07:50:00.000Z');

INSERT INTO recipients (user_id, name, email, phone, bank_name, account_ending, is_zelle_enrolled, created_at) VALUES
  (1, 'Maya Lin', 'maya.lin@example.demo', '(555) 390-1122', 'Pacific Federal Demo', '•••• 8812', 1, '2026-12-01T00:00:00.000Z'),
  (1, 'Marcus Vance', 'm.vance@example.demo', '(555) 742-9088', 'Meridian Commercial Bank', '•••• 3304', 1, '2026-12-01T00:00:00.000Z'),
  (1, 'Claire Sterling', 'claire.s@example.demo', '(555) 602-4519', 'Summit Credit Union Demo', '•••• 1940', 1, '2026-12-01T00:00:00.000Z');

INSERT INTO billers (id, user_id, name, category, account_number_masked, default_amount, auto_pay_enabled, due_day, created_at) VALUES
  (1, 1, 'Bay Area Electric & Gas', 'Utilities', '•••• 7741', 184.55, 1, 18, '2026-12-01T00:00:00.000Z'),
  (2, 1, 'Metro Fiber Internet', 'Internet & Cable', '•••• 2094', 79.99, 1, 22, '2026-12-01T00:00:00.000Z'),
  (3, 1, 'Harbor Residential HOA', 'Housing', '•••• 5502', 425, 0, 1, '2026-12-01T00:00:00.000Z');

INSERT INTO bill_payments
  (user_id, biller_id, biller_name, account_id, amount, scheduled_date, memo, status, reference_code, created_at)
VALUES
  (1, 1, 'Bay Area Electric & Gas', 3, 184.55, '2026-12-09', 'December Electric Bill', 'Completed', 'BP-SEED-0001', '2026-12-09T14:22:00.000Z'),
  (1, 2, 'Metro Fiber Internet', 3, 79.99, '2026-12-22', 'Auto-Pay Fiber Service', 'Scheduled', 'BP-SEED-0002', '2026-12-11T08:00:00.000Z'),
  (1, 3, 'Harbor Residential HOA', 3, 425, '2026-11-28', 'Cancelled duplicate schedule', 'Cancelled', 'BP-SEED-0003', '2026-11-25T15:10:00.000Z');

INSERT INTO notifications (user_id, category, title, message, is_read, created_at) VALUES
  (1, 'Account', 'Direct Deposit Received', 'A simulated direct deposit of $4,850.00 posted to Advantage Checking - 4102.', 0, '2026-12-11T09:15:00.000Z'),
  (1, 'Payment', 'Scheduled Bill Payment Reminder', 'Your simulated $79.99 payment to Metro Fiber Internet is scheduled for Dec 22, 2026.', 0, '2026-12-11T08:00:00.000Z'),
  (1, 'Security', 'Demonstration Security Active', 'Two-factor simulated alerts and login notifications are enabled on your demo profile.', 0, '2026-12-10T12:00:00.000Z'),
  (1, 'Announcement', 'Preferred Rewards Tier Status', 'You qualify for Preferred Rewards Platinum benefits including a +20% savings rate booster.', 1, '2026-12-01T08:00:00.000Z');

INSERT INTO cart_items (user_id, product_id, quantity, created_at) VALUES
  (1, 1, 1, '2026-12-01T00:00:00.000Z'),
  (1, 2, 1, '2026-12-01T00:00:00.000Z'),
  (1, 3, 1, '2026-12-01T00:00:00.000Z');

INSERT INTO rewards (user_id, points_balance, tier, next_tier, points_to_next_tier)
VALUES (1, 48250, 'Preferred Rewards Platinum', 'Preferred Rewards Diamond', 11750);

INSERT INTO reward_events (user_id, title, points_delta, event_type, occurred_at) VALUES
  (1, 'Premier Visa Dining & Travel Bonus', 2450, 'Bonus', '2026-12-10T21:15:00.000Z'),
  (1, 'Preferred Rewards Monthly Tier Bonus', 1500, 'Earned', '2026-12-01T08:00:00.000Z'),
  (1, 'Statement Credit Redemption (Simulated)', -5000, 'Redeemed', '2026-11-20T16:30:00.000Z'),
  (1, 'Everyday Card Purchase Rewards', 3200, 'Earned', '2026-11-15T11:00:00.000Z');

INSERT INTO statements
  (user_id, account_id, period_label, statement_date, opening_balance, closing_balance, total_credits, total_debits)
VALUES
  (1, 3, 'November 2026', '2026-11-30', 10120, 10365.30, 5500, 5254.70),
  (1, 2, 'November 2026', '2026-11-30', 224418.26, 226694.38, 2276.12, 0),
  (1, 1, 'November 2026', '2026-11-30', 1840.10, 2366.20, 950, 1476.10);

-- Preserve the second seeded customer used by the original demonstration admin directory.
INSERT INTO users
  (id, email, username, full_name, greeting_name, phone, address_line, city, state, postal_code,
   password_hash, role_id, membership_tier, created_at, updated_at)
VALUES
  (3, 'alex.rivera@meridiancommercial.demo', 'alex.rivera', 'Alex Rivera', 'Alex',
   '(555) 819-4421', '780 Pine Avenue, Apt 4B', 'Seattle', 'WA', '98101',
   NULL, 1, 'Preferred Rewards Gold', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z');

INSERT INTO accounts
  (id, user_id, institution_name, account_type, nickname, masked_number, available_balance, current_balance, credit_limit, apy_or_apr, status, created_at)
VALUES
  (4, 3, 'Meridian Commercial Bank', 'Checking', 'Alex Everyday Checking - 9104', '•••• 9104', 8420.15, 8420.15, NULL, '0.45% APY', 'Active', '2026-12-01T00:00:00.000Z'),
  (5, 3, 'Meridian Commercial Bank', 'Savings', 'Alex Reserve Savings - 5519', '•••• 5519', 41250.00, 41250.00, NULL, '4.15% APY', 'Active', '2026-12-01T00:00:00.000Z');

INSERT INTO rewards (user_id, points_balance, tier, next_tier, points_to_next_tier)
VALUES (3, 18400, 'Preferred Rewards Gold', 'Preferred Rewards Platinum', 6600);

INSERT INTO transactions
  (account_id, user_id, tx_type, category, merchant_or_title, description, amount, direction, status, balance_after, reference_code, is_simulated, occurred_at)
VALUES
  (4, 3, 'Direct Deposit', 'Income', 'Northstar Systems Payroll', 'Simulated bi-weekly payroll deposit', 3250.00, 'credit', 'Completed', 8420.15, 'TX-SEED-ALEX-01', 1, '2026-12-10T09:00:00.000Z'),
  (5, 3, 'Interest Credit', 'Interest', 'Monthly Savings Yield', 'Simulated monthly APY credit', 142.30, 'credit', 'Completed', 41250.00, 'TX-SEED-ALEX-02', 1, '2026-12-01T08:00:00.000Z');
