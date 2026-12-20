import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, rmSync, writeFileSync } from "node:fs";

const port = Number(process.env.BOA_TEST_PORT || 8788);
const varsFile = ".dev.vars";
if (existsSync(varsFile)) throw new Error("A .dev.vars file already exists; preserve it and rerun in a clean test workspace.");
writeFileSync(varsFile, "ADMIN_DEMO_PASSCODE=" + ["local", "test", "only"].join("-") + String.fromCharCode(10), { mode: 0o600 });
const base = `http://127.0.0.1:${port}`;
const child = spawn(
  process.execPath,
  ["node_modules/wrangler/bin/wrangler.js", "pages", "dev", "dist", "--local", "--ip", "127.0.0.1", "--port", String(port)],
  { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ADMIN_DEMO_PASSCODE: process.env.BOA_TEST_ADMIN_PASSCODE || "local-test-only" } },
);
let serverOutput = "";
child.stdout.on("data", (chunk) => { serverOutput += chunk.toString(); });
child.stderr.on("data", (chunk) => { serverOutput += chunk.toString(); });

async function waitForServer() {
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Pages dev exited early.\n${serverOutput}`);
    try {
      const response = await fetch(`${base}/api/health`);
      if (response.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Pages dev did not become ready.\n${serverOutput}`);
}

async function request(path, { method = "GET", token, body, rawBody } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined || rawBody !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`${base}${path}`, {
    method,
    headers,
    body: rawBody !== undefined ? rawBody : body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  return { status: response.status, data, headers: Object.fromEntries(response.headers.entries()) };
}

try {
  await waitForServer();

  const health = await request("/api/health");
  assert.equal(health.status, 200, "health endpoint should be available");
  assert.equal(health.headers["cache-control"], "no-store, max-age=0", "API responses must not be cached");
  assert.equal(health.headers["x-content-type-options"], "nosniff");
  assert.equal(health.headers["x-frame-options"], "DENY");
  assert.equal(health.headers["referrer-policy"], "strict-origin-when-cross-origin");

  const unauthenticated = await request("/api/accounts");
  assert.equal(unauthenticated.status, 401, "account data must require authentication");

  const login = await request("/api/auth/demo-customer", { method: "POST", body: {} });
  assert.equal(login.status, 200, "seeded demo customer should be able to create a session");
  assert.ok(login.data.token, "demo login should return a session token");
  const token = login.data.token;

  // Use a registered, password-backed CI customer for transfer tests so the
  // real Transaction PIN setup and verification flows are exercised.
  const registration = await request("/api/auth/register", {
    method: "POST",
    body: { fullName: "CI Test Customer", email: "ci.customer@example.demo", password: "Initial-Test-Pass-2026!" },
  });
  assert.equal(registration.status, 201, `customer registration should create a profile and session: ${JSON.stringify(registration.data)}`);
  const registeredToken = registration.data.token;
  const pinSetup = await request("/api/transaction-pin", {
    method: "POST", token: registeredToken,
    body: { currentPassword: "Initial-Test-Pass-2026!", pin: "2468", confirmPin: "2468" },
  });
  assert.equal(pinSetup.status, 200, `registered customer should configure a Transaction PIN: ${JSON.stringify(pinSetup.data)}`);
  assert.equal(pinSetup.data.configured, true);
  const pinStatus = await request("/api/transaction-pin", { token: registeredToken });
  assert.equal(pinStatus.status, 200);
  assert.equal(pinStatus.data.configured, true, "Transaction PIN should be configured for the CI customer");
  const transferAccountsResult = await request("/api/accounts", { token: registeredToken });
  assert.equal(transferAccountsResult.status, 200);
  const transferSource = transferAccountsResult.data.accounts.find((account) => account.accountType === "Checking");
  const transferDestination = transferAccountsResult.data.accounts.find((account) => account.accountType === "Savings");
  assert.ok(transferSource && transferDestination, "registered CI customer must have checking and savings accounts");
  const initialTransferTotal = Number(transferSource.availableBalance) + Number(transferDestination.availableBalance);

  const accountsResult = await request("/api/accounts", { token });
  assert.equal(accountsResult.status, 200, "customer should retrieve their accounts");
  assert.ok(Array.isArray(accountsResult.data.accounts) && accountsResult.data.accounts.length >= 2);
  const source = accountsResult.data.accounts.find((account) => account.accountType === "Checking");
  const destination = accountsResult.data.accounts.find((account) => account.accountType === "Savings");
  assert.ok(source && destination, "seeded customer must have checking and savings accounts");
  const initialTotal = Number(source.availableBalance) + Number(destination.availableBalance);

  const forbiddenAdmin = await request("/api/admin/overview", { token });
  assert.equal(forbiddenAdmin.status, 403, "customer session must not access administrator endpoints");

  const crossCustomerAccount = await request("/api/accounts/4", { token });
  assert.equal(crossCustomerAccount.status, 404, "customer must not read another customer's account");

  const invalidTransfer = await request("/api/transfers", {
    method: "POST", token: registeredToken,
    body: { transferKind: "internal", sourceAccountId: transferSource.id, destinationAccountId: transferSource.id, amount: 10, transactionPin: "2468" },
  });
  assert.equal(invalidTransfer.status, 400, "same-account transfer must be rejected");

  const transfer = await request("/api/transfers", {
    method: "POST", token: registeredToken,
    body: { transferKind: "internal", sourceAccountId: transferSource.id, destinationAccountId: transferDestination.id, amount: 1.25, memo: "CI integration test", transactionPin: "2468" },
  });
  assert.equal(transfer.status, 201, `valid simulated transfer should succeed: ${JSON.stringify(transfer.data)}`);

  const afterTransfer = await request("/api/accounts", { token: registeredToken });
  const updatedSource = afterTransfer.data.accounts.find((account) => account.id === transferSource.id);
  const updatedDestination = afterTransfer.data.accounts.find((account) => account.id === transferDestination.id);
  assert.equal(Number(updatedSource.availableBalance), Number(transferSource.availableBalance) - 1.25);
  assert.equal(Number(updatedDestination.availableBalance), Number(transferDestination.availableBalance) + 1.25);
  assert.equal(
    Number(updatedSource.availableBalance) + Number(updatedDestination.availableBalance),
    initialTransferTotal,
    "internal transfer must conserve the combined available balance",
  );

  const beforeConcurrentSource = Number(updatedSource.availableBalance);
  const beforeConcurrentDestination = Number(updatedDestination.availableBalance);
  const concurrentTransfers = await Promise.all(Array.from({ length: 8 }, () => request("/api/transfers", {
    method: "POST", token: registeredToken,
    body: { transferKind: "internal", sourceAccountId: transferSource.id, destinationAccountId: transferDestination.id, amount: 1, memo: "CI concurrent transfer", transactionPin: "2468" },
  })));
  assert.ok(concurrentTransfers.every((result) => result.status === 201),
    "all concurrent transfers within the available balance should complete");
  const afterConcurrent = await request("/api/accounts", { token: registeredToken });
  const concurrentSource = afterConcurrent.data.accounts.find((account) => account.id === transferSource.id);
  const concurrentDestination = afterConcurrent.data.accounts.find((account) => account.id === transferDestination.id);
  assert.equal(Number(concurrentSource.availableBalance), beforeConcurrentSource - 8,
    "concurrent transfers must not lose source-account debits");
  assert.equal(Number(concurrentDestination.availableBalance), beforeConcurrentDestination + 8,
    "concurrent transfers must credit the destination for every successful transfer");

  const billersResult = await request("/api/billers", { token: registeredToken });
  assert.equal(billersResult.status, 200, "registered CI customer should retrieve billers");
  const biller = billersResult.data.billers?.[0];
  assert.ok(biller, "seeded biller should exist");
  const beforeImmediatePayment = Number(concurrentSource.availableBalance);
  const immediatePayment = await request("/api/bill-payments", {
    method: "POST", token: registeredToken,
    body: { billerId: biller.id, accountId: transferSource.id, amount: 1, scheduledDate: new Date().toISOString().slice(0, 10), memo: "CI immediate payment", transactionPin: "2468" },
  });
  assert.equal(immediatePayment.status, 201, "immediate simulated bill payment should complete");
  assert.equal(immediatePayment.data.payment.status, "Completed");
  const afterImmediatePayment = await request("/api/accounts", { token: registeredToken });
  const sourceAfterPayment = afterImmediatePayment.data.accounts.find((account) => account.id === transferSource.id);
  assert.equal(Number(sourceAfterPayment.availableBalance), beforeImmediatePayment - 1,
    "immediate bill payment must debit the source account exactly once");

  const paymentListBeforeRejected = await request("/api/bill-payments", { token: registeredToken });
  const rejectedPayment = await request("/api/bill-payments", {
    method: "POST", token: registeredToken,
    body: { billerId: biller.id, accountId: transferSource.id, amount: 99999, scheduledDate: new Date().toISOString().slice(0, 10), memo: "CI rejected payment", transactionPin: "2468" },
  });
  assert.equal(rejectedPayment.status, 400, "bill payment above the allowed amount should be rejected");
  const paymentListAfterRejected = await request("/api/bill-payments", { token: registeredToken });
  assert.equal(paymentListAfterRejected.data.payments.length, paymentListBeforeRejected.data.payments.length,
    "rejected bill payment must not leave a payment record");

  const scheduledPayment = await request("/api/bill-payments", {
    method: "POST", token: registeredToken,
    body: { billerId: biller.id, accountId: transferSource.id, amount: 2.5, scheduledDate: "2099-01-01", memo: "CI scheduled payment", transactionPin: "2468" },
  });
  assert.equal(scheduledPayment.status, 201, `scheduled simulated bill payment should succeed: ${JSON.stringify(scheduledPayment.data)}`);
  const cancelledPayment = await request(`/api/bill-payments/${scheduledPayment.data.payment.id}/cancel`, { method: "POST", token: registeredToken, body: {} });
  assert.equal(cancelledPayment.status, 200, "scheduled payment should be cancellable");

  const opened = await request("/api/accounts/open", {
    method: "POST", token,
    body: { accountType: "Savings", nickname: "CI Integration Savings", initialDeposit: 25 },
  });
  assert.equal(opened.status, 201, `account opening should succeed: ${JSON.stringify(opened.data)}`);
  assert.equal(Number(opened.data.account.availableBalance), 25, "opening deposit should be reflected in the new account");

  const malformedCartWrite = await request("/api/cart", {
    method: "POST", token, rawBody: String.fromCharCode(123),
  });
  assert.equal(malformedCartWrite.status, 400, "malformed JSON in shared readJson handlers must return 400");

  const cart = await request("/api/cart", { token });
  assert.equal(cart.status, 200, "customer should retrieve their seeded cart");
  if (Array.isArray(cart.data.items) && cart.data.items.length > 0) {
    const checkout = await request("/api/cart/checkout", { method: "POST", token, body: {} });
    assert.equal(checkout.status, 200, `simulated product application checkout should succeed: ${JSON.stringify(checkout.data)}`);
    assert.ok(Number(checkout.data.count) > 0);
  }

  const recipientCreated = await request("/api/recipients", {
    method: "POST", token,
    body: { name: "CI Zelle Recipient", email: "ci-recipient@example.demo", phone: "5550109999", bankName: "Demo Partner Bank" },
  });
  assert.equal(recipientCreated.status, 201, "customer should be able to add a recipient");
  const beforeZelle = await request("/api/accounts", { token: registeredToken });
  const zelleBalance = Number(beforeZelle.data.accounts.find((account) => account.id === transferSource.id).availableBalance);
  const ciRecipients = await request("/api/recipients", { token: registeredToken });
  assert.equal(ciRecipients.status, 200);
  const ciRecipient = ciRecipients.data.recipients?.[0];
  assert.ok(ciRecipient, "registered CI customer should have a seeded recipient");
  const zelle = await request("/api/transfers", {
    method: "POST", token: registeredToken,
    body: { transferKind: "zelle", sourceAccountId: transferSource.id, recipientId: ciRecipient.id, amount: 1, memo: "CI simulated recipient transfer", transactionPin: "2468" },
  });
  assert.equal(zelle.status, 201, `simulated recipient transfer should succeed: ${JSON.stringify(zelle.data)}`);
  const afterZelle = await request("/api/accounts", { token: registeredToken });
  assert.equal(Number(afterZelle.data.accounts.find((account) => account.id === transferSource.id).availableBalance), zelleBalance - 1);

  const checkImage = "data:image/png;base64,iVBORw0KGgo=";
  const beforeCheck = Number(afterZelle.data.accounts.find((account) => account.id === transferSource.id).availableBalance);
  const checkDeposit = await request("/api/check-deposits", {
    method: "POST", token: registeredToken,
    body: { accountId: transferSource.id, amount: 12.34, checkNumber: "CI-1042", frontImageData: checkImage, backImageData: checkImage },
  });
  assert.equal(checkDeposit.status, 201, "simulated check deposit should succeed");
  const afterCheck = await request("/api/accounts", { token: registeredToken });
  assert.equal(Number(afterCheck.data.accounts.find((account) => account.id === transferSource.id).availableBalance), beforeCheck + 12.34);
  const deposits = await request("/api/check-deposits", { token: registeredToken });
  assert.ok(deposits.data.deposits.some((deposit) => deposit.id === checkDeposit.data.deposit.id));
  const invalidCheck = await request("/api/check-deposits", {
    method: "POST", token: registeredToken,
    body: { accountId: transferSource.id, amount: 10, frontImageData: "invalid", backImageData: checkImage },
  });
  assert.equal(invalidCheck.status, 400);

  const registeredMe = await request("/api/auth/me", { token: registeredToken });
  assert.equal(registeredMe.status, 200);
  assert.equal(registeredMe.data.user.email, "ci.customer@example.demo");
  const duplicateRegistration = await request("/api/auth/register", {
    method: "POST",
    body: { fullName: "CI Test Customer", email: "CI.CUSTOMER@example.demo", password: "Initial-Test-Pass-2026!" },
  });
  assert.equal(duplicateRegistration.status, 409);

  const resetRequested = await request("/api/auth/request-reset", {
    method: "POST", body: { email: "ci.customer@example.demo" },
  });
  assert.equal(resetRequested.status, 200);
  assert.match(resetRequested.data.demoInboxCode, /^\d{6}$/);
  const reset = await request("/api/auth/reset-password", {
    method: "POST",
    body: { email: "ci.customer@example.demo", code: resetRequested.data.demoInboxCode, newPassword: "Updated-Test-Pass-2026!" },
  });
  assert.equal(reset.status, 200);
  const resetRevokedSession = await request("/api/auth/me", { token: registeredToken });
  assert.equal(resetRevokedSession.status, 401, "password reset must revoke all existing sessions");
  const replayReset = await request("/api/auth/reset-password", {
    method: "POST",
    body: { email: "ci.customer@example.demo", code: resetRequested.data.demoInboxCode, newPassword: "Another-Test-Pass-2026!" },
  });
  assert.equal(replayReset.status, 400, "reset code must not be reusable");
  const oldPassword = await request("/api/auth/login", {
    method: "POST", body: { email: "ci.customer@example.demo", password: "Initial-Test-Pass-2026!" },
  });
  assert.equal(oldPassword.status, 401);
  const newPassword = await request("/api/auth/login", {
    method: "POST", body: { email: "ci.customer@example.demo", password: "Updated-Test-Pass-2026!" },
  });
  assert.equal(newPassword.status, 503, "valid password login should require Resend email configuration");
  const invalidOtp = await request("/api/auth/verify-login-otp", {
  method: "POST", body: { challengeToken: "invalid-challenge-token", code: "123456" },
  });
  assert.equal(invalidOtp.status, 400, "invalid login OTP challenge must be rejected");
  const logout = await request("/api/auth/logout", { method: "POST", token: registeredToken, body: {} });
  assert.equal(logout.status, 200);
  const revokedSession = await request("/api/auth/me", { token: registeredToken });
  assert.equal(revokedSession.status, 401, "logout must revoke the session");

  const adminStatus = await request("/api/auth/admin-status");
  assert.equal(adminStatus.status, 200);
  assert.equal(adminStatus.data.configured, true, "local Pages Functions must receive the administrator secret");
  const adminClaim = await request("/api/auth/admin-claim", {
    method: "POST", body: { password: "untrusted-value" },
  });
  assert.equal(adminClaim.status, 403, "public administrator claim must be disabled");
  const adminLogin = await request("/api/auth/admin-login", {
    method: "POST", body: { email: "admin@meridiancrest.demo", password: "local-test-only" },
  });
  assert.equal(adminLogin.status, 200, "administrator must authenticate using the server-side secret");
  const adminToken = adminLogin.data.token;

  const balanceBeforeAdmin = await request("/api/accounts", { token });
  const beforeAdminAmount = Number(balanceBeforeAdmin.data.accounts.find((account) => account.id === source.id).availableBalance);
  const adminCredit = await request(`/api/admin/accounts/${source.id}`, {
    method: "POST", token: adminToken,
    body: { adjustmentType: "credit", amount: 5, reason: "CI admin credit verification" },
  });
  assert.equal(adminCredit.status, 200, "administrator credit adjustment should succeed");
  const afterCredit = await request("/api/accounts", { token });
  assert.equal(Number(afterCredit.data.accounts.find((account) => account.id === source.id).availableBalance), beforeAdminAmount + 5);
  const adminDebit = await request(`/api/admin/accounts/${source.id}`, {
    method: "POST", token: adminToken,
    body: { adjustmentType: "debit", amount: 2, reason: "CI admin debit verification" },
  });
  assert.equal(adminDebit.status, 200, "administrator debit adjustment should succeed with available funds");
  const rejectedAdminDebit = await request(`/api/admin/accounts/${source.id}`, {
    method: "POST", token: adminToken,
    body: { adjustmentType: "debit", amount: 500000, reason: "CI insufficient balance verification" },
  });
  assert.equal(rejectedAdminDebit.status, 400, "administrator debit must not overdraw a deposit account");
  const customerAdminAccess = await request("/api/admin/overview", { token });
  assert.equal(customerAdminAccess.status, 403, "customer session must remain blocked from admin endpoints");

  console.log("Pages Functions endpoint integration checks passed.");
  console.log("Validated authentication, role isolation, account ownership, transfer balance conservation, scheduled bill-pay cancellation, account opening, admin authentication and adjustments, and cart checkout.");
} finally {
  child.kill("SIGTERM");
}
