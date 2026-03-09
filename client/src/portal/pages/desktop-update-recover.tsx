import { DesktopOnboardingFaq, DesktopOnboardingSection, DesktopOnboardingShell, RecoveryWarning } from "../components/desktop-onboarding-shell";

export default function DesktopUpdateRecoverPage() {
  return (
    <DesktopOnboardingShell
      activePage="recover"
      title="Update/Replace Host & Recover Data"
      description="Use this playbook before Host updates, during hardware replacement, and when recovering from corruption."
    >
      <DesktopOnboardingSection title="Before any Host update">
        <ol className="list-decimal ml-5 space-y-2">
          <li>
            On current Host, run <code>File → Back Up Now</code>.
          </li>
          <li>Confirm the new backup file appears in the network backup folder.</li>
          <li>Proceed with update only after backup confirmation.</li>
        </ol>
      </DesktopOnboardingSection>

      <DesktopOnboardingSection title="Update Host app on same computer">
        <ol className="list-decimal ml-5 space-y-2">
          <li>Install the newer Otto release on the Host computer.</li>
          <li>Launch Otto and verify data is present.</li>
          <li>Verify backups still run and backup folder is still configured.</li>
          <li>If activation check fails, retry, then use the portal support flow if needed.</li>
        </ol>
      </DesktopOnboardingSection>

      <DesktopOnboardingSection title="Replace Host computer (new hardware)">
        <ol className="list-decimal ml-5 space-y-2">
          <li>Install Otto on the replacement machine.</li>
          <li>Choose Host and complete setup with a claim code from the Otto Portal.</li>
          <li>
            If activation says the office is already activated on another Host, go to the Otto Portal dashboard and use &quot;Replace Host computer,&quot; then
            retry activation with the recovery claim code.
          </li>
          <li>
            Restore data: <code>File → Restore Data…</code> and select the latest backup from the network folder.
          </li>
          <li>
            After restore, on each Client use <code>File → Change Connection…</code> and reconnect with new Host address and pairing code.
          </li>
          <li>Test one Client connection and sync before resuming normal operations.</li>
        </ol>
      </DesktopOnboardingSection>

      <DesktopOnboardingSection title="Recover if Host is corrupted">
        <ol className="list-decimal ml-5 space-y-2">
          <li>
            If Otto still opens, run <code>File → Back Up Now</code> first.
          </li>
          <li>Reinstall Otto on the Host.</li>
          <li>
            If data is missing or inconsistent, run <code>File → Restore Data…</code> from the latest known-good backup.
          </li>
          <li>Restore replaces current Host data.</li>
        </ol>
        <div className="mt-3">
          <RecoveryWarning />
        </div>
      </DesktopOnboardingSection>

      <DesktopOnboardingSection title="Recovery edge cases">
        <ol className="list-decimal ml-5 space-y-2">
          <li>If no network backup exists and old Host is unavailable, full recovery may not be possible.</li>
          <li>If old Host is still accessible, try restoring from Host local backups.</li>
          <li>After any recovery, immediately set or verify shared network backup folder.</li>
        </ol>
      </DesktopOnboardingSection>

      <DesktopOnboardingSection title="Post-recovery checklist">
        <ol className="list-decimal ml-5 space-y-2">
          <li>Validate expected users, jobs, and history are present.</li>
          <li>Validate one Client can connect and sync changes.</li>
          <li>
            Run <code>File → Back Up Now</code> and verify a fresh backup file is created.
          </li>
        </ol>
      </DesktopOnboardingSection>

      <DesktopOnboardingFaq />
    </DesktopOnboardingShell>
  );
}
