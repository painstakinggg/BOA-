export interface EmailDeliveryEnv {
  RESEND_API_KEY?: string;
}

export interface VerificationEmailInput {
  to: string;
  code: string;
  expiresInMinutes?: number;
}

const FROM = "Account Notifications <noreply@baameric.online>";
const REPLY_TO = "noreply@baameric.online";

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
  const text = [
    "Account verification",
    "",
    `Your verification code is: ${input.code}`,
    `This code expires in ${expiry} minutes.`,
    "",
    "If you did not request this code, you can ignore this email.",
    "",
    "This message is from an independently operated application at baameric.online and is not affiliated with Bank of America.",
  ].join("\n");

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:32px 16px;background:#f3f5f8;font-family:Arial,Helvetica,sans-serif;color:#172033">
    <main style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e5e9f0;border-radius:16px;padding:32px">
      <p style="margin:0 0 8px;color:#52627a;font-size:12px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase">Account security</p>
      <h1 style="margin:0 0 12px;font-size:25px;line-height:1.25">Account verification</h1>
      <p style="margin:0 0 24px;color:#52627a;font-size:15px;line-height:1.6">A request was made to verify your email address. Use the code below to continue.</p>
      <section style="padding:24px;background:#f4f7fb;border:1px solid #e4eaf2;border-radius:12px;text-align:center">
        <p style="margin:0 0 10px;color:#52627a;font-size:11px;font-weight:700;letter-spacing:1.3px">YOUR VERIFICATION CODE</p>
        <div style="font-size:34px;font-weight:700;letter-spacing:9px;color:#14243b">${safeCode}</div>
        <p style="margin:12px 0 0;color:#52627a;font-size:13px">Expires in ${expiry} minutes</p>
      </section>
      <p style="margin:24px 0 0;color:#52627a;font-size:14px;line-height:1.6">If you did not request this code, you can safely ignore this message.</p>
      <hr style="margin:28px 0;border:0;border-top:1px solid #e8edf3" />
      <p style="margin:0;color:#738096;font-size:11px;line-height:1.6">This email is sent by an independently operated application at baameric.online. It is not affiliated with, endorsed by, or operated by Bank of America.</p>
      <p style="margin:12px 0 0;color:#738096;font-size:11px">Account Notifications · noreply@baameric.online</p>
    </main>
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
      subject: "Your account verification code",
      text,
      html,
    }),
  });

  const result = await response.json().catch(() => ({})) as {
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
