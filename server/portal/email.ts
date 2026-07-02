/**
 * Portal email service — powered by Resend.
 * Uses RESEND_API_KEY secret directly. Never cache the client.
 */
import { Resend } from "resend";

const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || "Otto <noreply@ottojobtracker.com>";

async function getResendClient(): Promise<{ client: Resend; from: string }> {
  // trim(): the deploy seeds unused feature secrets with a whitespace
  // placeholder (Secret Manager versions can't be truly empty), which must
  // read as not-configured.
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) throw new Error("RESEND_API_KEY is not configured");
  return { client: new Resend(apiKey), from: FROM_EMAIL };
}

function appOrigin(): string {
  return process.env.APP_ORIGIN || "https://ottojobtracker.com";
}

/** Shared email wrapper for consistent branding */
function emailHtml(body: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Otto</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f4f5;padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
          <!-- Logo / header -->
          <tr>
            <td align="center" style="padding-bottom:24px;">
              <span style="display:inline-block;font-size:22px;font-weight:700;color:#111827;letter-spacing:-0.5px;">
                ✦ Otto
              </span>
            </td>
          </tr>
          <!-- Card -->
          <tr>
            <td style="background:#ffffff;border-radius:12px;padding:40px 36px;box-shadow:0 1px 3px rgba(0,0,0,0.08);">
              ${body}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding-top:24px;text-align:center;font-size:12px;color:#9ca3af;">
              Otto Job Tracker &nbsp;·&nbsp; You're receiving this because you have an Otto account.<br/>
              If this wasn't you, ignore this email — no action is needed.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function ctaButton(url: string, label: string): string {
  return `<a href="${url}" style="display:inline-block;margin:28px 0 8px;padding:14px 28px;background:#4f46e5;color:#ffffff;border-radius:8px;text-decoration:none;font-size:15px;font-weight:600;letter-spacing:0.1px;">${label}</a>`;
}

/** Send email verification link after signup */
export async function sendVerificationEmail(to: string, token: string, firstName?: string | null) {
  try {
    const { client, from } = await getResendClient();
    const url = `${appOrigin()}/portal/verify-email?token=${token}`;
    const greeting = firstName ? `Hi ${firstName},` : "Hi there,";

    await client.emails.send({
      from,
      to,
      subject: "Verify your Otto account email",
      html: emailHtml(`
        <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#111827;">Verify your email</h1>
        <p style="margin:0 0 16px;font-size:15px;color:#4b5563;line-height:1.6;">${greeting}</p>
        <p style="margin:0;font-size:15px;color:#4b5563;line-height:1.6;">
          Thanks for signing up for Otto! Please confirm your email address to finish setting up your account.
        </p>
        <div style="text-align:center;">
          ${ctaButton(url, "Verify Email Address")}
        </div>
        <p style="margin:16px 0 0;font-size:13px;color:#9ca3af;line-height:1.6;">
          This link expires in <strong>24 hours</strong>. If you didn't create an Otto account, you can safely ignore this email.
        </p>
        <p style="margin:12px 0 0;font-size:12px;color:#d1d5db;">
          Or copy this link: <span style="color:#6b7280;">${url}</span>
        </p>
      `),
      text: `${greeting}\n\nThanks for signing up for Otto! Verify your email address:\n${url}\n\nThis link expires in 24 hours.`,
    });
  } catch (err) {
    console.error("[email] sendVerificationEmail failed:", err);
  }
}

/** Send password reset link */
export async function sendPasswordResetEmail(to: string, token: string, firstName?: string | null) {
  try {
    const { client, from } = await getResendClient();
    const url = `${appOrigin()}/portal/reset-password?token=${token}`;
    const greeting = firstName ? `Hi ${firstName},` : "Hi there,";

    await client.emails.send({
      from,
      to,
      subject: "Reset your Otto password",
      html: emailHtml(`
        <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#111827;">Reset your password</h1>
        <p style="margin:0 0 16px;font-size:15px;color:#4b5563;line-height:1.6;">${greeting}</p>
        <p style="margin:0;font-size:15px;color:#4b5563;line-height:1.6;">
          We received a request to reset the password for your Otto account. Click the button below to choose a new password.
        </p>
        <div style="text-align:center;">
          ${ctaButton(url, "Reset Password")}
        </div>
        <p style="margin:16px 0 0;font-size:13px;color:#9ca3af;line-height:1.6;">
          This link expires in <strong>1 hour</strong>. If you didn't request a password reset, your password remains unchanged — no action needed.
        </p>
        <p style="margin:12px 0 0;font-size:12px;color:#d1d5db;">
          Or copy this link: <span style="color:#6b7280;">${url}</span>
        </p>
      `),
      text: `${greeting}\n\nReset your Otto password:\n${url}\n\nThis link expires in 1 hour. If you didn't request this, ignore this email.`,
    });
  } catch (err) {
    console.error("[email] sendPasswordResetEmail failed:", err);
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
    const greeting = firstName ? `Hi ${firstName},` : "Hi there,";
    const amount = amountCents != null ? `$${(amountCents / 100).toFixed(2)}` : null;
    const dashUrl = `${appOrigin()}/portal/dashboard`;

    const trialLine = trialEnd
      ? `Your <strong>free trial</strong> runs until <strong>${trialEnd.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</strong>. You won't be charged until then.`
      : amount
      ? `Your subscription is now active. <strong>${amount}</strong> has been charged to your card.`
      : "Your subscription is now active.";

    await client.emails.send({
      from,
      to,
      subject: "Your Otto subscription is confirmed",
      html: emailHtml(`
        <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#111827;">Subscription confirmed ✓</h1>
        <p style="margin:0 0 16px;font-size:15px;color:#4b5563;line-height:1.6;">${greeting}</p>
        <p style="margin:0 0 12px;font-size:15px;color:#4b5563;line-height:1.6;">
          You're all set! Otto is now active for <strong>${officeName}</strong>.
        </p>
        <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:16px 20px;margin:20px 0;">
          <p style="margin:0;font-size:14px;color:#166534;line-height:1.6;">${trialLine}</p>
        </div>
        <p style="margin:0;font-size:15px;color:#4b5563;line-height:1.6;">
          Head to your dashboard to start managing jobs and download the desktop app.
        </p>
        <div style="text-align:center;">
          ${ctaButton(dashUrl, "Go to Dashboard")}
        </div>
      `),
      text: `${greeting}\n\nYou're all set! Otto is now active for ${officeName}.\n\n${trialLine}\n\nDashboard: ${dashUrl}`,
    });
  } catch (err) {
    console.error("[email] sendSubscriptionConfirmationEmail failed:", err);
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
    const greeting = firstName ? `Hi ${firstName},` : "Hi there,";
    const amount = `$${(amountCents / 100).toFixed(2)}`;
    const nextDate = nextPeriodEnd
      ? nextPeriodEnd.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
      : null;
    const billingUrl = `${appOrigin()}/portal/billing`;

    await client.emails.send({
      from,
      to,
      subject: `Otto payment receipt — ${amount}`,
      html: emailHtml(`
        <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#111827;">Payment received ✓</h1>
        <p style="margin:0 0 16px;font-size:15px;color:#4b5563;line-height:1.6;">${greeting}</p>
        <p style="margin:0 0 20px;font-size:15px;color:#4b5563;line-height:1.6;">
          We've received your payment for <strong>${officeName}</strong>. Here's your receipt.
        </p>
        <table width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;margin-bottom:20px;">
          <tr>
            <td style="padding:14px 20px;font-size:14px;color:#374151;border-bottom:1px solid #e5e7eb;">
              <strong>Amount paid</strong>
            </td>
            <td style="padding:14px 20px;font-size:14px;color:#111827;font-weight:600;text-align:right;border-bottom:1px solid #e5e7eb;">
              ${amount}
            </td>
          </tr>
          <tr>
            <td style="padding:14px 20px;font-size:14px;color:#374151;">
              <strong>Practice</strong>
            </td>
            <td style="padding:14px 20px;font-size:14px;color:#111827;text-align:right;">
              ${officeName}
            </td>
          </tr>
          ${nextDate ? `
          <tr>
            <td style="padding:14px 20px;font-size:14px;color:#374151;border-top:1px solid #e5e7eb;">
              <strong>Next billing date</strong>
            </td>
            <td style="padding:14px 20px;font-size:14px;color:#111827;text-align:right;border-top:1px solid #e5e7eb;">
              ${nextDate}
            </td>
          </tr>` : ""}
        </table>
        <div style="text-align:center;">
          ${ctaButton(billingUrl, "View Billing")}
        </div>
      `),
      text: `${greeting}\n\nPayment of ${amount} received for ${officeName}.${nextDate ? `\nNext billing date: ${nextDate}.` : ""}\n\nBilling: ${billingUrl}`,
    });
  } catch (err) {
    console.error("[email] sendPaymentReceiptEmail failed:", err);
  }
}

/** Send proactive warning that the saved payment method is about to expire. */
export async function sendPaymentMethodExpiringEmail(
  to: string,
  officeName: string,
  cardBrand: string,
  cardLast4: string,
  expMonth: number,
  expYear: number,
  firstName?: string | null,
) {
  try {
    const { client, from } = await getResendClient();
    const greeting = firstName ? `Hi ${firstName},` : "Hi there,";
    const billingUrl = `${appOrigin()}/portal/billing`;
    const expDisplay = `${String(expMonth).padStart(2, "0")}/${String(expYear).slice(-2)}`;
    const brand = cardBrand.charAt(0).toUpperCase() + cardBrand.slice(1);

    await client.emails.send({
      from,
      to,
      subject: `Your Otto payment card expires soon`,
      html: emailHtml(`
        <p style="font-size:16px;line-height:1.5;color:#111827;margin:0 0 16px;">${greeting}</p>
        <p style="font-size:15px;line-height:1.6;color:#374151;margin:0 0 8px;">
          The card on file for <strong>${officeName}</strong> (${brand} ending in ${cardLast4}) expires <strong>${expDisplay}</strong>.
          Update it now to keep your subscription uninterrupted.
        </p>
        <div style="text-align:center;">
          ${ctaButton(billingUrl, "Update Payment Method")}
        </div>
        <p style="font-size:13px;line-height:1.5;color:#6b7280;margin:24px 0 0;">
          If you've already updated your card, you can safely ignore this email.
        </p>
      `),
      text: `${greeting}\n\nThe card on file for ${officeName} (${brand} ending in ${cardLast4}) expires ${expDisplay}. Update it to avoid interruption:\n\n${billingUrl}`,
    });
    console.log(`[email] Sent expiring-card warning to ${to} (${brand} ****${cardLast4} ${expDisplay})`);
  } catch (err) {
    console.error("[email] sendPaymentMethodExpiringEmail failed:", err);
  }
}

/** Send notification when a recurring payment fails */
export async function sendPaymentFailedEmail(
  to: string,
  officeName: string,
  firstName?: string | null,
) {
  try {
    const { client, from } = await getResendClient();
    const greeting = firstName ? `Hi ${firstName},` : "Hi there,";
    const billingUrl = `${appOrigin()}/portal/billing`;

    await client.emails.send({
      from,
      to,
      subject: "Action needed: Otto payment failed",
      html: emailHtml(`
        <p style="font-size:16px;line-height:1.5;color:#111827;margin:0 0 16px;">${greeting}</p>
        <p style="font-size:15px;line-height:1.6;color:#374151;margin:0 0 8px;">
          We weren't able to process your payment for <strong>${officeName}</strong>.
          Your account will remain active for 7 days while we retry.
        </p>
        <p style="font-size:15px;line-height:1.6;color:#374151;margin:0 0 8px;">
          To avoid any interruption, please update your payment method:
        </p>
        <div style="text-align:center;">
          ${ctaButton(billingUrl, "Update Payment Method")}
        </div>
        <p style="font-size:13px;line-height:1.5;color:#6b7280;margin:24px 0 0;">
          If you've already resolved this, you can safely ignore this email.
        </p>
      `),
      text: `${greeting}\n\nWe weren't able to process your payment for ${officeName}. Your account will remain active for 7 days.\n\nUpdate your payment method: ${billingUrl}`,
    });
  } catch (err) {
    console.error("[email] sendPaymentFailedEmail failed:", err);
  }
}

/** Send trial ending reminder (2 days before expiry) */
export async function sendTrialEndingEmail(
  to: string,
  officeName: string,
  daysLeft: number,
  trialEndsAt: Date,
  firstName?: string | null,
) {
  try {
    const { client, from } = await getResendClient();
    const greeting = firstName ? `Hi ${firstName},` : "Hi there,";
    const billingUrl = `${appOrigin()}/portal/billing`;
    const trialEndDate = trialEndsAt.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
    });

    await client.emails.send({
      from,
      to,
      subject: `Your Otto trial ends in ${daysLeft} day${daysLeft !== 1 ? "s" : ""}`,
      html: emailHtml(`
        <p style="font-size:16px;line-height:1.5;color:#111827;margin:0 0 16px;">${greeting}</p>
        <p style="font-size:15px;line-height:1.6;color:#374151;margin:0 0 8px;">
          Your free trial for <strong>${officeName}</strong> ends <strong>${trialEndDate}</strong>
          (${daysLeft} day${daysLeft !== 1 ? "s" : ""} from now).
          After that, your team will lose access to Otto until you subscribe.
        </p>
        <p style="font-size:15px;line-height:1.6;color:#374151;margin:0 0 8px;">
          Add a payment method now to keep Otto running without any interruption:
        </p>
        <div style="text-align:center;">
          ${ctaButton(billingUrl, "Add Payment Method")}
        </div>
        <p style="font-size:13px;line-height:1.5;color:#6b7280;margin:24px 0 0;">
          Your data is safe regardless — nothing is deleted when a trial ends. You can subscribe anytime to pick up right where you left off.
        </p>
      `),
      text: `${greeting}\n\nYour free trial for ${officeName} ends ${trialEndDate} (${daysLeft} day${daysLeft !== 1 ? "s" : ""} from now). Add a payment method to keep using Otto:\n\n${billingUrl}\n\nYour data is safe — nothing is deleted when a trial ends.`,
    });
    console.log(`[email] Sent trial ending reminder to ${to} (${daysLeft}d left)`);
  } catch (err) {
    console.error("[email] sendTrialEndingEmail failed:", err);
  }
}

/** Send reminder on the day the trial ends (T-0) */
export async function sendTrialEndsTodayEmail(
  to: string,
  officeName: string,
  trialEndsAt: Date,
  firstName?: string | null,
) {
  try {
    const { client, from } = await getResendClient();
    const greeting = firstName ? `Hi ${firstName},` : "Hi there,";
    const billingUrl = `${appOrigin()}/portal/billing`;
    const cutoffTime = trialEndsAt.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    });

    await client.emails.send({
      from,
      to,
      subject: `Your Otto trial ends today`,
      html: emailHtml(`
        <p style="font-size:16px;line-height:1.5;color:#111827;margin:0 0 16px;">${greeting}</p>
        <p style="font-size:15px;line-height:1.6;color:#374151;margin:0 0 8px;">
          Your free trial for <strong>${officeName}</strong> ends today at <strong>${cutoffTime}</strong>.
          If Otto's been useful, add a payment method to keep it running:
        </p>
        <div style="text-align:center;">
          ${ctaButton(billingUrl, "Add Payment Method")}
        </div>
        <p style="font-size:13px;line-height:1.5;color:#6b7280;margin:24px 0 0;">
          Not ready? No problem \u2014 your data stays safe and you can subscribe anytime. Otto will stay fully functional for 3 more days before going read-only.
        </p>
      `),
      text: `${greeting}\n\nYour free trial for ${officeName} ends today at ${cutoffTime}. Add a payment method to keep Otto running:\n\n${billingUrl}\n\nNot ready? Your data stays safe — Otto remains functional for 3 more days before going read-only.`,
    });
    console.log(`[email] Sent T-0 trial-ends-today reminder to ${to}`);
  } catch (err) {
    console.error("[email] sendTrialEndsTodayEmail failed:", err);
  }
}

/** Send confirmation when a subscription is canceled */
export async function sendCancellationEmail(
  to: string,
  officeName: string,
  firstName?: string | null,
) {
  try {
    const { client, from } = await getResendClient();
    const greeting = firstName ? `Hi ${firstName},` : "Hi there,";
    const billingUrl = `${appOrigin()}/portal/billing`;

    await client.emails.send({
      from,
      to,
      subject: "Your Otto subscription has been canceled",
      html: emailHtml(`
        <p style="font-size:16px;line-height:1.5;color:#111827;margin:0 0 16px;">${greeting}</p>
        <p style="font-size:15px;line-height:1.6;color:#374151;margin:0 0 8px;">
          Your subscription for <strong>${officeName}</strong> has been canceled. Your team will no longer have access to Otto.
        </p>
        <p style="font-size:15px;line-height:1.6;color:#374151;margin:0 0 8px;">
          Your data is safe — nothing has been deleted. If you change your mind, you can resubscribe anytime:
        </p>
        <div style="text-align:center;">
          ${ctaButton(billingUrl, "Resubscribe")}
        </div>
        <p style="font-size:13px;line-height:1.5;color:#6b7280;margin:24px 0 0;">
          If you have any questions or feedback, reply to this email — we'd love to hear from you.
        </p>
      `),
      text: `${greeting}\n\nYour subscription for ${officeName} has been canceled. Your data is safe.\n\nResubscribe anytime: ${billingUrl}`,
    });
  } catch (err) {
    console.error("[email] sendCancellationEmail failed:", err);
  }
}

/** Send grace period warning after trial has expired but before account is disabled */
export async function sendTrialGracePeriodEmail(
  to: string,
  officeName: string,
  daysLeft: number,
  graceEndsAt: Date,
  firstName?: string | null,
) {
  try {
    const { client, from } = await getResendClient();
    const greeting = firstName ? `Hi ${firstName},` : "Hi there,";
    const billingUrl = `${appOrigin()}/portal/billing`;
    const graceEndDate = graceEndsAt.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
    });

    await client.emails.send({
      from,
      to,
      subject: `Your Otto trial has expired \u2014 ${daysLeft} day${daysLeft !== 1 ? "s" : ""} to subscribe`,
      html: emailHtml(`
        <p style="font-size:16px;line-height:1.5;color:#111827;margin:0 0 16px;">${greeting}</p>
        <p style="font-size:15px;line-height:1.6;color:#374151;margin:0 0 8px;">
          Your free trial for <strong>${officeName}</strong> has expired. Your office is still fully functional until
          <strong>${graceEndDate}</strong> (${daysLeft} day${daysLeft !== 1 ? "s" : ""} from now).
          After that, Otto goes read-only until you subscribe.
        </p>
        <p style="font-size:15px;line-height:1.6;color:#374151;margin:0 0 8px;">
          Subscribe now to keep your team using Otto without interruption:
        </p>
        <div style="text-align:center;">
          ${ctaButton(billingUrl, "Add Payment Method")}
        </div>
        <p style="font-size:13px;line-height:1.5;color:#6b7280;margin:24px 0 0;">
          Your data is safe regardless \u2014 nothing is deleted. You can subscribe anytime to restore full access.
        </p>
      `),
      text: `${greeting}\n\nYour free trial for ${officeName} has expired. Your office stays functional until ${graceEndDate} (${daysLeft} day${daysLeft !== 1 ? "s" : ""} from now), then goes read-only.\n\nSubscribe now: ${billingUrl}\n\nYour data is safe.`,
    });
    console.log(`[email] Sent trial grace period warning to ${to} (${daysLeft}d left)`);
  } catch (err) {
    console.error("[email] sendTrialGracePeriodEmail failed:", err);
  }
}

/** Send notification when an office has been disabled (trial expired or payment failed) */
export async function sendAccountDisabledEmail(
  to: string,
  officeName: string,
  reason: "trial_expired" | "payment_failed",
  firstName?: string | null,
) {
  try {
    const { client, from } = await getResendClient();
    const greeting = firstName ? `Hi ${firstName},` : "Hi there,";
    const billingUrl = `${appOrigin()}/portal/billing`;

    const reasonText = reason === "trial_expired"
      ? "your free trial period has ended"
      : "your payment could not be processed after multiple attempts";

    const ctaLabel = reason === "trial_expired" ? "Subscribe Now" : "Update Payment Method";

    await client.emails.send({
      from,
      to,
      subject: `Otto access paused for ${officeName}`,
      html: emailHtml(`
        <p style="font-size:16px;line-height:1.5;color:#111827;margin:0 0 16px;">${greeting}</p>
        <p style="font-size:15px;line-height:1.6;color:#374151;margin:0 0 8px;">
          Heads up \u2014 we've paused access to <strong>${officeName}</strong> because ${reasonText}.
          Your team can't create or update jobs until this is resolved, but everything else is waiting right where you left it.
        </p>
        <p style="font-size:15px;line-height:1.6;color:#374151;margin:0 0 8px;">
          <strong>Your data is completely safe.</strong> Nothing has been deleted. One click to restore full access:
        </p>
        <div style="text-align:center;">
          ${ctaButton(billingUrl, ctaLabel)}
        </div>
        <p style="font-size:13px;line-height:1.5;color:#6b7280;margin:24px 0 0;">
          Questions? Just reply to this email \u2014 we're here to help.
        </p>
      `),
      text: `${greeting}\n\nHeads up — we've paused access to ${officeName} because ${reasonText}. Your data is safe, nothing has been deleted.\n\nRestore access: ${billingUrl}`,
    });
    console.log(`[email] Sent account disabled email to ${to} (reason: ${reason})`);
  } catch (err) {
    console.error("[email] sendAccountDisabledEmail failed:", err);
  }
}
