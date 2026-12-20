export interface EmailDeliveryEnv {
  GMAIL_RELAY_URL?: string;
  GMAIL_RELAY_SECRET?: string;
}

export interface VerificationEmailInput {
  to: string;
  code: string;
  expiresInMinutes?: number;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

export async function sendVerificationEmail(
  env: EmailDeliveryEnv,
  input: VerificationEmailInput,
): Promise<{ id: string }> {
  const relayUrl = env.GMAIL_RELAY_URL?.trim();
  const relaySecret = env.GMAIL_RELAY_SECRET?.trim();

  if (!relayUrl || !relaySecret) {
    throw new Error("Gmail email delivery is not configured on this environment.");
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(relayUrl);
  } catch {
    throw new Error("Gmail email relay URL is invalid.");
  }
  if (parsedUrl.protocol !== "https:" || parsedUrl.hostname !== "script.google.com") {
    throw new Error("Gmail email relay must use the official HTTPS Apps Script URL.");
  }

  const to = input.to.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    throw new Error("A valid recipient email address is required.");
  }
  if (!/^\d{6}$/.test(input.code)) {
    throw new Error("Verification code must contain exactly six digits.");
  }

  const expiry = Math.min(Math.max(input.expiresInMinutes ?? 10, 1), 30);
  const safeCode = escapeHtml(input.code);
  const subject = "[BOA DEMO] Your sign-in verification code";

  const text = [
    "BOA — Simulated banking demonstration",
    "",
    "This is an automated verification email for the BOA demonstration application.",
    "BOA is a simulated banking demo and is not affiliated with Bank of America.",
    "",
    "Your one-time sign-in verification code is:",
    input.code,
    "",
    `This code expires in ${expiry} minutes. Never share it with anyone.`,
    "",
    "If you did not attempt to sign in to the demo, you can ignore this email.",
  ].join("\n");

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:32px 16px;background-color:#f3f5f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;margin:0 auto;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden;">
    <tr>
      <td style="padding:32px;">
        <div style="display:inline-block;background-color:#142b4a;color:#ffffff;font-size:15px;font-weight:700;letter-spacing:0.06em;padding:12px 18px;border-radius:10px;margin:0 0 24px 0;">BOA DEMO</div>
        <h1 style="margin:0 0 14px 0;font-size:22px;line-height:1.3;font-weight:700;color:#111827;">Confirm your sign-in</h1>
        <p style="margin:0 0 24px 0;font-size:16px;line-height:1.5;color:#374151;">Use this one-time verification code to continue:</p>
        <div style="margin:0 0 24px 0;font-family:Consolas,monospace;font-size:36px;font-weight:700;letter-spacing:8px;color:#142b4a;">${safeCode}</div>
        <p style="margin:0 0 16px 0;font-size:15px;line-height:1.55;color:#1f2937;">This code expires in ${expiry} minutes. Never share it with anyone.</p>
        <p style="margin:0 0 20px 0;font-size:13px;line-height:1.55;color:#6b7280;">BOA is a simulated banking demonstration and is not affiliated with Bank of America or any other financial institution.</p>
        <hr style="margin:24px 0 18px 0;border:0;border-top:1px solid #e5e7eb;" />
        <p style="margin:0;font-size:13px;line-height:1.55;color:#6b7280;">If you did not attempt to sign in to the demo, you can ignore this email.</p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  let response: Response;
  try {
    response = await fetch(relayUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret: relaySecret, to, subject, text, html }),
    });
  } catch {
    throw new Error("Could not reach the Gmail email relay.");
  }

  const result = (await response.json().catch(() => ({}))) as {
    status?: number;
    message?: string;
  };

  if (!response.ok || result.status !== 200) {
    throw new Error(result.message || "Gmail email relay rejected the request.");
  }

  return { id: "gmail-relay" };
}
