/**
 * Portal email service — powered by Resend (Replit integration).
 * Never cache the client; tokens expire.
 */
import { Resend } from "resend";

async function getResendClient(): Promise<{ client: Resend; from: string }> {
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY
    ? "repl " + process.env.REPL_IDENTITY
    : process.env.WEB_REPL_RENEWAL
    ? "depl " + process.env.WEB_REPL_RENEWAL
    : null;

  if (!xReplitToken || !hostname) {
    throw new Error("Resend: REPLIT_CONNECTORS_HOSTNAME or identity token not found");
  }

  const data = await fetch(
    `https://${hostname}/api/v2/connection?include_secrets=true&connector_names=resend`,
    {
      headers: {
        Accept: "application/json",
        "X-Replit-Token": xReplitToken,
      },
    }
  ).then((r) => r.json());

  const settings = data.items?.[0]?.settings;
  if (!settings?.api_key) throw new Error("Resend not connected");

  return {
    client: new Resend(settings.api_key),
    from: settings.from_email || "Otto <noreply@ottojobtracker.com>",
  };
}

function appOrigin(): string {
  // In production REPLIT_DEPLOYMENT is set; fall back to localhost for dev
  if (process.env.REPLIT_DEPLOYMENT) {
    const slug = process.env.REPLIT_DEV_DOMAIN || "";
    return slug ? `https://${slug}` : "https://ottojobtracker.com";
  }
  return process.env.APP_ORIGIN || "http://localhost:5000";
}

/** Send email verification link after signup */
export async function sendVerificationEmail(to: string, token: string, firstName?: string | null) {
  try {
    const { client, from } = await getResendClient();
    const url = `${appOrigin()}/portal/verify-email?token=${token}`;
    const name = firstName ? `Hi ${firstName},` : "Hi there,";

    await client.emails.send({
      from,
      to,
      subject: "Verify your Otto account email",
      html: `
        <div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#111">
          <h2 style="font-size:20px;margin-bottom:8px">Verify your email address</h2>
          <p style="color:#555">${name}</p>
          <p style="color:#555">Please verify your email address to finish setting up your Otto account.</p>
          <a href="${url}" style="display:inline-block;margin:20px 0;padding:12px 24px;background:#4f46e5;color:#fff;border-radius:6px;text-decoration:none;font-weight:600">
            Verify Email
          </a>
          <p style="color:#999;font-size:13px">This link expires in 24 hours. If you didn't create an Otto account, you can safely ignore this email.</p>
          <hr style="border:none;border-top:1px solid #eee;margin:24px 0"/>
          <p style="color:#bbb;font-size:12px">Otto Job Tracker · ottojobtracker.com</p>
        </div>
      `,
      text: `${name}\n\nVerify your email: ${url}\n\nThis link expires in 24 hours.`,
    });
  } catch (err) {
    console.error("[email] sendVerificationEmail failed:", err);
  }
}

/** Send payment confirmation when a new subscription is created */
export async function sendSubscriptionConfirmationEmail(
  to: string,
  officeName: string,
  amountCents: number | null,
  trialEnd: Date | null,
  firstName?: string | null
) {
  try {
    const { client, from } = await getResendClient();
    const name = firstName ? `Hi ${firstName},` : "Hi there,";
    const amount = amountCents != null ? `$${(amountCents / 100).toFixed(2)}` : null;
    const trialText = trialEnd
      ? `Your free trial runs until <strong>${trialEnd.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</strong>. You won't be charged until then.`
      : amount
      ? `Your subscription is now active. <strong>${amount}</strong> has been charged.`
      : "Your subscription is now active.";

    await client.emails.send({
      from,
      to,
      subject: "Your Otto subscription is confirmed",
      html: `
        <div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#111">
          <h2 style="font-size:20px;margin-bottom:8px">Subscription confirmed ✓</h2>
          <p style="color:#555">${name}</p>
          <p style="color:#555">Thanks for subscribing to Otto for <strong>${officeName}</strong>.</p>
          <p style="color:#555">${trialText}</p>
          <a href="${appOrigin()}/portal/dashboard" style="display:inline-block;margin:20px 0;padding:12px 24px;background:#4f46e5;color:#fff;border-radius:6px;text-decoration:none;font-weight:600">
            Go to Dashboard
          </a>
          <hr style="border:none;border-top:1px solid #eee;margin:24px 0"/>
          <p style="color:#bbb;font-size:12px">Otto Job Tracker · ottojobtracker.com</p>
        </div>
      `,
      text: `${name}\n\nThanks for subscribing to Otto for ${officeName}.\n\n${trialText}\n\nDashboard: ${appOrigin()}/portal/dashboard`,
    });
  } catch (err) {
    console.error("[email] sendSubscriptionConfirmationEmail failed:", err);
  }
}

/** Send password reset link */
export async function sendPasswordResetEmail(to: string, token: string, firstName?: string | null) {
  try {
    const { client, from } = await getResendClient();
    const url = `${appOrigin()}/portal/reset-password?token=${token}`;
    const name = firstName ? `Hi ${firstName},` : "Hi there,";

    await client.emails.send({
      from,
      to,
      subject: "Reset your Otto password",
      html: `
        <div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#111">
          <h2 style="font-size:20px;margin-bottom:8px">Reset your password</h2>
          <p style="color:#555">${name}</p>
          <p style="color:#555">We received a request to reset the password for your Otto account. Click the button below to choose a new password.</p>
          <a href="${url}" style="display:inline-block;margin:20px 0;padding:12px 24px;background:#4f46e5;color:#fff;border-radius:6px;text-decoration:none;font-weight:600">
            Reset Password
          </a>
          <p style="color:#999;font-size:13px">This link expires in 1 hour. If you didn't request a password reset, you can safely ignore this email — your password won't change.</p>
          <hr style="border:none;border-top:1px solid #eee;margin:24px 0"/>
          <p style="color:#bbb;font-size:12px">Otto Job Tracker · ottojobtracker.com</p>
        </div>
      `,
      text: `${name}\n\nReset your Otto password: ${url}\n\nThis link expires in 1 hour. If you didn't request this, ignore this email.`,
    });
  } catch (err) {
    console.error("[email] sendPasswordResetEmail failed:", err);
  }
}

/** Send recurring payment receipt (subscription renewals only) */
export async function sendPaymentReceiptEmail(
  to: string,
  officeName: string,
  amountCents: number,
  nextPeriodEnd: Date | null,
  firstName?: string | null
) {
  try {
    const { client, from } = await getResendClient();
    const name = firstName ? `Hi ${firstName},` : "Hi there,";
    const amount = `$${(amountCents / 100).toFixed(2)}`;
    const nextDate = nextPeriodEnd
      ? nextPeriodEnd.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
      : null;

    await client.emails.send({
      from,
      to,
      subject: `Otto payment receipt — ${amount}`,
      html: `
        <div style="font-family:sans-serif;max-width:520px;margin:0 auto;color:#111">
          <h2 style="font-size:20px;margin-bottom:8px">Payment received ✓</h2>
          <p style="color:#555">${name}</p>
          <p style="color:#555">We received your payment of <strong>${amount}</strong> for <strong>${officeName}</strong>.</p>
          ${nextDate ? `<p style="color:#555">Your next billing date is <strong>${nextDate}</strong>.</p>` : ""}
          <a href="${appOrigin()}/portal/billing" style="display:inline-block;margin:20px 0;padding:12px 24px;background:#4f46e5;color:#fff;border-radius:6px;text-decoration:none;font-weight:600">
            View Billing
          </a>
          <hr style="border:none;border-top:1px solid #eee;margin:24px 0"/>
          <p style="color:#bbb;font-size:12px">Otto Job Tracker · ottojobtracker.com</p>
        </div>
      `,
      text: `${name}\n\nPayment of ${amount} received for ${officeName}.${nextDate ? `\nNext billing date: ${nextDate}.` : ""}\n\nBilling: ${appOrigin()}/portal/billing`,
    });
  } catch (err) {
    console.error("[email] sendPaymentReceiptEmail failed:", err);
  }
}
