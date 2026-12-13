export interface EmailDeliveryEnv {
  RESEND_API_KEY?: string;
}

export interface VerificationEmailInput {
  to: string;
  code: string;
  expiresInMinutes?: number;
}

const FROM = "Baameric Security <noreply@baameric.online>";
const REPLY_TO = "noreply@baameric.online";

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
  const apiKey = env.RESEND_API_KEY?.trim();
  if (!apiKey) throw new Error("Email delivery is not configured.");

  const to = input.to.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    throw new Error("A valid recipient email address is required.");
  }
  if (!/^\d{6}$/.test(input.code)) {
    throw new Error("Verification code must contain exactly six digits.");
  }

  const expiry = Math.min(Math.max(input.expiresInMinutes ?? 10, 1), 30);
  const safeCode = escapeHtml(input.code);
  const subject = `${input.code} is your verification code`;

  const text = [
    "BANK OF AMERICA — Confirm your sign-in",
    "",
    "Use this one-time verification code to continue:",
    "",
    input.code,
    "",
    `This code expires in ${expiry} minutes. Never share it with anyone.`,
    "",
    "If you did not attempt to sign in, you can ignore this email.",
    "",
    ].join("\n");

    const html = `<!doctype html>
    <html lang="en">
    <body style="margin:0;padding:32px 16px;background-color:#f3f5f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;margin:0 auto;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="padding:32px;">
          <div style="display:inline-block;background-color:#9e1b32;color:#ffffff;font-size:15px;font-weight:700;letter-spacing:0.06em;padding:12px 18px;border-radius:10px;margin:0 0 24px 0;">
            BANK OF AMERICA
          </div>

          <h1 style="margin:0 0 14px 0;font-size:22px;line-height:1.3;font-weight:700;color:#111827;">
            Confirm your sign-in
          </h1>

          <p style="margin:0 0 24px 0;font-size:16px;line-height:1.5;color:#374151;">
            Use this one-time verification code to continue:
          </p>

          <div style="margin:0 0 24px 0;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:36px;font-weight:700;letter-spacing:8px;color:#9e1b32;">
            ${safeCode}
          </div>

          <p style="margin:0 0 16px 0;font-size:15px;line-height:1.55;color:#1f2937;">
            This code expires in ${expiry} minutes. Never share it with anyone, including anyone claiming to represent support.
          </p>

          <p style="margin:0;font-size:14px;line-height:1.55;color:#6b7280;">
            If you did not attempt to sign in, you can ignore this email.
          </p>

          <hr style="margin:28px 0 18px 0;border:0;border-top:1px solid #e5e7eb;" />

          <p style="margin:0;font-size:11px;line-height:1.55;color:#6b7280;">
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: FROM,
      to: [to],
      reply_to: REPLY_TO,
      subject,
      text,
      html,
    }),
  });

  const result = (await response.json().catch(() => ({}))) as {
    id?: string;
    message?: string;
    name?: string;
  };
  if (!response.ok || !result.id) {
    throw new Error(
      result.message || result.name || `Email provider request failed (${response.status}).`,
    );
  }
  return { id: result.id };
}
