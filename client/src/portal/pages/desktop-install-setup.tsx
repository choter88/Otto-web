import { DesktopOnboardingFaq, DesktopOnboardingSection, DesktopOnboardingShell } from "../components/desktop-onboarding-shell";

export default function DesktopInstallSetupPage() {
  return (
    <DesktopOnboardingShell
      activePage="install"
      title="Install & Set Up Otto Desktop"
      description="Use this checklist right after download to get your Host computer and Clients connected correctly."
    >
      <DesktopOnboardingSection title="Before you start">
        <p className="mb-3">
          In this guide, we use the term Host computer (Main computer) for the primary office machine.
        </p>
        <ol className="list-decimal ml-5 space-y-2">
          <li>All computers must be on the same office network (same Wi-Fi or Ethernet).</li>
          <li>Pick one computer to be the Host computer. It should stay on during business hours.</li>
          <li>Have your Otto Portal account credentials (email and password) ready.</li>
          <li>If migrating from Otto Web, export your migration snapshot before starting Host setup.</li>
        </ol>
      </DesktopOnboardingSection>

      <DesktopOnboardingSection title="Existing Otto Web users (export/import)">
        <ol className="list-decimal ml-5 space-y-2">
          <li>In Otto Web, export a migration snapshot file (<code>.otto-snapshot.json</code>).</li>
          <li>Save it in a secure location.</li>
          <li>On the Host during first-time setup, choose &quot;Import snapshot&quot; and select the file.</li>
          <li>Important: snapshot import is only for a fresh Host with no existing data.</li>
        </ol>
      </DesktopOnboardingSection>

      <DesktopOnboardingSection title="Install and set up the Host">
        <ol className="list-decimal ml-5 space-y-2">
          <li>Install Otto Desktop from the downloaded release.</li>
          <li>Open Otto and choose Host.</li>
          <li>
            Complete one-time setup:
            <ul className="list-disc ml-5 mt-1 space-y-1">
              <li>Sign in with your Otto Portal email and password</li>
              <li>Select your office (auto-selected if you only have one)</li>
            </ul>
          </li>
          <li>If migrating, import snapshot during this setup flow.</li>
          <li>After setup, sign in and confirm the Team area is accessible for approval workflows.</li>
        </ol>
      </DesktopOnboardingSection>

      <DesktopOnboardingSection title="Set up backups on the Host">
        <ol className="list-decimal ml-5 space-y-2">
          <li>
            On the Host, open <code>File → Choose Backup Folder…</code>
          </li>
          <li>Choose a shared office network folder (not a local-only folder).</li>
          <li>
            Recommended examples:
            <ul className="list-disc ml-5 mt-1 space-y-1">
              <li>
                Mac: <code>/Volumes/&lt;OfficeShare&gt;/OttoBackups</code>
              </li>
              <li>
                Windows: <code>\\SERVER\Share\OttoBackups</code> or <code>Z:\OttoBackups</code>
              </li>
            </ul>
          </li>
          <li>
            Run <code>File → Back Up Now</code> and confirm a file was created (<code>otto-backup-&lt;timestamp&gt;.sqlite</code>).
          </li>
          <li>
            Local backups also run on the Host, but network backups are required for disaster recovery if the Host is replaced.
          </li>
        </ol>
      </DesktopOnboardingSection>

      <DesktopOnboardingSection title="Install and set up Clients">
        <ol className="list-decimal ml-5 space-y-2">
          <li>Install Otto Desktop on each Client computer.</li>
          <li>Choose Client.</li>
          <li>
            Click <code>Auto-detect Main Computer</code> (recommended). If needed, enter values manually from Host{" "}
            <code>File → Show Host Address…</code>:
            <ul className="list-disc ml-5 mt-1 space-y-1">
              <li>Host address</li>
              <li>Pairing code</li>
            </ul>
          </li>
          <li>
            Click <code>Test Connection</code>.
          </li>
          <li>Approve the connection request on the Host when prompted.</li>
          <li>
            Click <code>Save & Restart</code> on the Client.
          </li>
          <li>
            User sign-in and onboarding:
            <ul className="list-disc ml-5 mt-1 space-y-1">
              <li>Existing user signs in with Login ID + Password.</li>
              <li>Existing user can also use quick unlock with Login ID + 6-digit PIN.</li>
              <li>
                New user clicks &quot;First time here?&quot; and submits: first name, last name, Login ID, password + confirm password, and
                6-digit PIN + confirm PIN.
              </li>
              <li>Owner/Manager approves request on Host in Team.</li>
            </ul>
          </li>
          <li>Windows note: if prompted by firewall, allow Otto on Private network.</li>
        </ol>
      </DesktopOnboardingSection>

      <DesktopOnboardingSection title="Final validation checklist">
        <ol className="list-decimal ml-5 space-y-2">
          <li>Confirm at least one Client can sign in.</li>
          <li>Create or edit one test record from a Client and verify it appears on the Host.</li>
          <li>Confirm backup folder is configured and a recent backup exists.</li>
        </ol>
      </DesktopOnboardingSection>

      <DesktopOnboardingFaq />
    </DesktopOnboardingShell>
  );
}
