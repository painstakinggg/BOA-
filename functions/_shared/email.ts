export interface EmailDeliveryEnv {
  BREVO_API_KEY?: string;
  BREVO_SENDER_EMAIL?: string;
}

export interface VerificationEmailInput {
  to: string;
  code: string;
  expiresInMinutes?: number;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    };
    return entities[character];
  });
}

export async function sendVerificationEmail(
  env: EmailDeliveryEnv,
  input: VerificationEmailInput,
): Promise<{ id: string }> {
  const apiKey = env.BREVO_API_KEY?.trim();
  const senderEmail = env.BREVO_SENDER_EMAIL?.trim().toLowerCase();
  if (!apiKey || !senderEmail) {
    throw new Error("Brevo email delivery is not configured. Set BREVO_API_KEY and BREVO_SENDER_EMAIL for this environment.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail)) {
    throw new Error("BREVO_SENDER_EMAIL must be a valid, authenticated sender address.");
  }

  const to = input.to.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new Error("A valid recipient email address is required.");
  if (!/^\d{6}$/.test(input.code)) throw new Error("Verification code must contain exactly six digits.");

  const expiry = Math.min(Math.max(input.expiresInMinutes ?? 10, 1), 30);
  const safeCode = escapeHtml(input.code);
  const subject = "Verify your email address";
  const text = [
    "Hello,", "",
    "We received a request to verify your email address.", "",
    "Use the verification code below to continue.", "",
    "YOUR VERIFICATION CODE", input.code, "",
    `Valid for ${expiry} minutes.`, "",
    "If you did not request this verification, you can safely ignore this email.", "",
    "Never share your verification code with anyone.", "",
    "Regards,", "Meridian Commercial Bank Security Team", "",
    "Automated security notification. Please do not reply to this email.",
  ].join("\n");

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:32px 16px;background-color:#f3f5f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;margin:0 auto;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden;">
    <tr><td style="padding:32px;">
      <div style="display:inline-block;background-color:#9e1b32;color:#ffffff;font-size:15px;font-weight:700;letter-spacing:0.04em;padding:12px 18px;border-radius:10px;margin:0 0 24px 0;">MERIDIAN COMMERCIAL BANK</div>
      <h1 style="margin:0 0 14px 0;font-size:22px;line-height:1.3;font-weight:700;color:#111827;">Verify your email address</h1>
      <p style="margin:0 0 24px 0;font-size:16px;line-height:1.5;color:#374151;">We received a request to verify your email address. Use the verification code below to continue.</p>
      <p style="margin:0 0 8px 0;font-size:11px;font-weight:700;letter-spacing:0.12em;color:#6b7280;">YOUR VERIFICATION CODE</p>
      <div style="margin:0 0 24px 0;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:36px;font-weight:700;letter-spacing:8px;color:#9e1b32;">${safeCode}</div>
      <p style="margin:0 0 16px 0;font-size:15px;line-height:1.55;color:#1f2937;">Valid for ${expiry} minutes. Never share your verification code with anyone.</p>
      <p style="margin:0;font-size:14px;line-height:1.55;color:#6b7280;">If you did not request this verification, you can safely ignore this email.</p>
      <hr style="margin:28px 0 18px 0;border:0;border-top:1px solid #e5e7eb;" />
      <p style="margin:0;font-size:11px;line-height:1.55;color:#6b7280;">Meridian Commercial Bank Security Team<br/>Automated security notification. Please do not reply to this email.</p>
    </td></tr>
  </table>
</body>
</html>`;

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": apiKey, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "Meridian Commercial Bank Security Team", email: senderEmail },
      to: [{ email: to }],
      replyTo: { email: senderEmail, name: "Meridian Commercial Bank Security Team" },
      subject, textContent: text, htmlContent: html,
    }),
  });

  const result = (await response.json().catch(() => ({}))) as { messageId?: string; message?: string; code?: string };
  if (!response.ok || !result.messageId) {
    throw new Error(result.message || result.code || `Brevo email request failed (${response.status}).`);
  }
  return { id: result.messageId };
}
