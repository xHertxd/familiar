import Link from "next/link";

export default function HowToUsePage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-8 px-6 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            FAMILIAR Guide
          </p>
          <h1 className="text-3xl font-bold text-slate-900">How to Use FAMILIAR</h1>
        </div>
        <div className="flex gap-3">
          <Link
            href="/"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            ← Home
          </Link>
          <Link
            href="/login"
            className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
          >
            Go to Login
          </Link>
        </div>
      </header>

      <section className="rounded-2xl border border-teal-200 bg-teal-50 p-5 space-y-2">
        <h2 className="text-lg font-bold text-teal-950">How Accounts & Devices Work</h2>
        <p className="text-sm text-teal-900">
          <strong>Caregivers</strong> create their own email/password account and add one or more
          patient profiles inside the Caregiver Portal. <strong>Patients never create accounts</strong>{" "}
          on their own—the caregiver signs into the patient&apos;s device using the{" "}
          <em>Patient Device Login</em> (login only) and selects which patient profile that device
          serves.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900">Step 1 — Caregiver Setup</h2>
        <div className="grid gap-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="font-semibold text-slate-900">1. Sign Up or Sign In (Caregiver Portal)</h3>
            <p className="mt-1 text-sm text-slate-600">
              Open <strong>Caregiver Login / Sign Up</strong>, enter your email and password, and
              name your first patient profile. You can add additional patients anytime from the
              Caregiver Portal header.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="font-semibold text-slate-900">2. Set a 4–6 Digit Quick-Unlock PIN</h3>
            <p className="mt-1 text-sm text-slate-600">
              Save a Quick-Unlock PIN per patient so you can temporarily return from Patient Mode to
              Caregiver Mode without re-typing your email and password.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="font-semibold text-slate-900">3. Add Trusted People</h3>
            <p className="mt-1 text-sm text-slate-600">
              Add family members and caregivers with their relationship, gentle introduction, and a
              conversation prompt. Use <em>Phonetic Aliases</em> for English/Hindi spelling
              variants. <strong>Private Caregiver Notes</strong> are strictly hidden from Patient
              Mode. Use <em>Preview Patient View</em> to verify what your loved one sees.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="font-semibold text-slate-900">4. Record or Upload Familiar Voices</h3>
            <p className="mt-1 text-sm text-slate-600">
              Record a warm voice message right in the browser or upload an audio file, optionally
              linked to a family member. Recordings are stored in private storage and played via
              short-lived signed URLs.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="font-semibold text-slate-900">5. Set Daily Reminders & Trusted Contacts</h3>
            <p className="mt-1 text-sm text-slate-600">
              Schedule gentle reminders (once, daily, weekdays, weekends, or specific days of the
              week) and add at least one primary Trusted Contact for the &ldquo;I Need Help&rdquo;
              flow.
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900">
          Step 2 — Pairing the Patient&apos;s Device (Login Only)
        </h2>
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2 text-sm text-slate-700">
          <p>
            <strong>Option A (From this device):</strong> Inside the Caregiver Portal, select the
            patient and click <strong>Switch to Patient Mode →</strong>.
          </p>
          <p>
            <strong>Option B (On the patient&apos;s own phone/tablet):</strong> Open{" "}
            <strong>Patient Device Login</strong>, sign in with your caregiver email and password,
            and tap the patient profile for that device.
          </p>
          <p className="text-slate-600">
            In both cases, the caregiver JWT is immediately erased from browser storage and replaced
            with a restricted patient-only session token.
          </p>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900">Step 3 — Daily Use in Patient Mode</h2>
        <ul className="grid gap-3 sm:grid-cols-2 text-sm text-slate-700">
          <li className="rounded-xl border border-slate-200 bg-white p-4">
            <strong className="text-slate-900">Trusted People</strong>
            <p className="mt-1 text-slate-600">
              Browse approved family cards and tap <em>Read Aloud</em> to hear gentle introductions.
              An always-visible <em>Stop Speaking</em> button stops audio immediately.
            </p>
          </li>
          <li className="rounded-xl border border-slate-200 bg-white p-4">
            <strong className="text-slate-900">Familiar Voices</strong>
            <p className="mt-1 text-slate-600">
              Clearly labelled as <em>Recorded voice message</em> so it is never mistaken for a live
              call, with simple Play, Pause, and Stop controls.
            </p>
          </li>
          <li className="rounded-xl border border-slate-200 bg-white p-4">
            <strong className="text-slate-900">My Reminders</strong>
            <p className="mt-1 text-slate-600">
              Shows today&apos;s routine and next due reminder. Tapping <em>Got it</em> records that
              the prompt was seen—it never claims medication was swallowed. Works offline too!
            </p>
          </li>
          <li className="rounded-xl border border-slate-200 bg-white p-4">
            <strong className="text-slate-900">Voice Assistant & I Need Help</strong>
            <p className="mt-1 text-slate-600">
              Hold/tap the mic or type a question in English or Hindi. Tapping{" "}
              <em>I Need Help</em> always asks for confirmation before showing the call button.
            </p>
          </li>
        </ul>
      </section>

      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 space-y-2 text-sm text-amber-950">
        <h2 className="font-bold">Safety & Privacy Commitments</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>Never guesses identity—only verified matches show a name.</li>
          <li>Patient sessions receive <code>403 Forbidden</code> on every caregiver endpoint.</li>
          <li>Caregiver <code>private_notes</code> never leave caregiver endpoints.</li>
          <li>Raw camera scans and voice command clips are never persisted.</li>
          <li>Not a medical diagnostic tool or emergency 911/112 replacement.</li>
        </ul>
      </section>
    </main>
  );
}
