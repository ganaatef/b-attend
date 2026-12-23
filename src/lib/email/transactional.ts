export type TransactionalEmail = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

export type EmailDeliveryResult = {
  sent: boolean;
  provider: "resend" | "brevo" | "disabled";
  messageId?: string;
  error?: string;
};

type Provider = { name: "resend" | "brevo"; key: string; from: string };

/**
 * EMAIL_PROVIDER picks the service: "resend" (needs a domain of ours verified
 * there) or "brevo" (works with one verified sender address, no domain).
 * EMAIL_FROM is "name@domain" or "Name <name@domain>".
 */
function provider(): Provider | { error: string } {
  const name = String(process.env.EMAIL_PROVIDER ?? "disabled").toLowerCase();
  if (name !== "resend" && name !== "brevo") return { error: "EMAIL_PROVIDER is not configured" };
  const key = name === "resend" ? process.env.RESEND_API_KEY : process.env.BREVO_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return { error: `${name === "resend" ? "RESEND_API_KEY" : "BREVO_API_KEY"} or EMAIL_FROM is missing` };
  return { name, key, from };
}

/** True when emails can be sent; says nothing about the key being right. */
export function emailConfigured(): boolean {
  return !("error" in provider());
}

export function parseSender(from: string): { name: string; email: string } {
  const match = /^\s*(.*?)\s*<([^<>]+)>\s*$/.exec(from);
  return match ? { name: match[1].replace(/^"|"$/g, "") || "B-Attend", email: match[2].trim() } : { name: "B-Attend", email: from.trim() };
}

/**
 * Sends one email through the configured service's HTTPS API (no SDK). When
 * none is configured nothing is sent and the caller falls back to handing the
 * link over by hand; a password is never part of an email.
 */
export async function sendTransactionalEmail(message: TransactionalEmail): Promise<EmailDeliveryResult> {
  const service = provider();
  if ("error" in service) return { sent: false, provider: "disabled", error: service.error };

  const request = service.name === "resend"
    ? {
        url: "https://api.resend.com/emails",
        headers: { Authorization: `Bearer ${service.key}` } as Record<string, string>,
        body: { from: service.from, to: [message.to], subject: message.subject, text: message.text, ...(message.html ? { html: message.html } : {}) },
      }
    : {
        url: "https://api.brevo.com/v3/smtp/email",
        headers: { "api-key": service.key, accept: "application/json" } as Record<string, string>,
        // Brevo takes one body: the HTML when there is one.
        body: { sender: parseSender(service.from), to: [{ email: message.to }], subject: message.subject, ...(message.html ? { htmlContent: message.html } : { textContent: message.text }) },
      };

  try {
    const response = await fetch(request.url, {
      method: "POST",
      headers: { ...request.headers, "Content-Type": "application/json" },
      body: JSON.stringify(request.body),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    const body = await response.json().catch(() => ({})) as { id?: string; messageId?: string; message?: string };
    if (!response.ok) return { sent: false, provider: service.name, error: body.message || `Email provider returned ${response.status}` };
    return { sent: true, provider: service.name, messageId: body.id ?? body.messageId };
  } catch (error) {
    return { sent: false, provider: service.name, error: error instanceof Error ? error.message : "EMAIL_DELIVERY_FAILED" };
  }
}
