type WelcomeActivationEmailInput = {
  getDesktopUrl: string;
  activationCode: string;
};

export type WelcomeActivationEmail = {
  subject: string;
  text: string;
  html: string;
};

export function buildWelcomeActivationEmail(
  input: WelcomeActivationEmailInput,
): WelcomeActivationEmail {
  const activationLink = `otto://activate?activationCode=${encodeURIComponent(input.activationCode)}`;

  const subject = "Welcome to Otto — Download & Activate";

  const text = [
    "Welcome to Otto Desktop!",
    "",
    "Get Otto Desktop (download + backup license file):",
    input.getDesktopUrl,
    "",
    "Activate Otto (recommended):",
    activationLink,
    "",
    "If the Activate link doesn’t work:",
    `1) Open ${input.getDesktopUrl}`,
    "2) Click “Download license file” on the Host (main computer)",
    "3) Double-click the downloaded .otto-license file on the Host computer",
    "4) Open Otto and complete setup (the Activation Code will be prefilled)",
    "",
    "Host vs Client quick setup:",
    "1) Install on the Host, choose Host setup, and save the Staff code",
    "2) Install on each Client, choose Client, then enter the Host address and pairing code shown on the Host",
    "",
    "Privacy note: No patient data is stored in the cloud.",
  ].join("\n");

  const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${subject}</title>
  </head>
  <body style="margin:0;background:#f6f7fb;font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#111827;">
    <div style="max-width:640px;margin:0 auto;padding:24px;">
      <div style="background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;padding:24px;">
        <h1 style="margin:0 0 12px;font-size:22px;line-height:1.2;">Welcome to Otto Desktop</h1>
        <p style="margin:0 0 16px;color:#374151;font-size:14px;line-height:1.5;">
          Otto runs on your office computers. No patient data is stored in the cloud.
        </p>

        <div style="margin:18px 0 10px;">
          <a href="${input.getDesktopUrl}" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;padding:12px 16px;border-radius:10px;font-weight:600;font-size:14px;">
            Download Otto Desktop
          </a>
        </div>

        <div style="margin:10px 0 18px;">
          <a href="${activationLink}" style="display:inline-block;background:#16a34a;color:#ffffff;text-decoration:none;padding:12px 16px;border-radius:10px;font-weight:600;font-size:14px;">
            Activate Otto
          </a>
          <p style="margin:8px 0 0;color:#6b7280;font-size:12px;line-height:1.4;">
            If Otto isn’t installed yet, install it first, then click Activate.
          </p>
        </div>

        <h2 style="margin:0 0 8px;font-size:16px;">If Activate doesn’t work</h2>
        <p style="margin:0 0 12px;color:#374151;font-size:14px;line-height:1.5;">
          Open the download page and use the backup license file:
        </p>
        <ol style="margin:0 0 18px;padding-left:18px;color:#374151;font-size:14px;line-height:1.5;">
          <li>Open <a href="${input.getDesktopUrl}" style="color:#4f46e5;text-decoration:none;">Get Otto Desktop</a></li>
          <li>Click “Download license file” on the Host (main computer)</li>
          <li>Double-click the downloaded <code>.otto-license</code> file on the Host computer</li>
          <li>Open Otto and complete setup (the Activation Code will be prefilled)</li>
        </ol>

        <h2 style="margin:0 0 8px;font-size:16px;">Host vs Client quick setup</h2>
        <ol style="margin:0;padding-left:18px;color:#374151;font-size:14px;line-height:1.5;">
          <li>Install on the Host, choose Host setup, and save the Staff code</li>
          <li>Install on each Client, choose Client, then enter the Host address and pairing code shown on the Host</li>
        </ol>

        <p style="margin:18px 0 0;color:#6b7280;font-size:12px;line-height:1.4;">
          Security note: Your Activation Code is a secret. Keep it private.
        </p>
      </div>
    </div>
  </body>
</html>`;

  return { subject, text, html };
}

