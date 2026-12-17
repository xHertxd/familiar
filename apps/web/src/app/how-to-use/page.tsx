import Link from "next/link";

export default function HowToUsePage() {
  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col">
      <div className="w-full max-w-5xl mx-auto px-gutter-md sm:px-gutter-lg py-gutter-md sm:py-gutter-lg flex-1 flex flex-col gap-gutter-lg">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <Link
            href="/"
            className="inline-flex items-center gap-gutter-xs min-h-[40px] font-label text-label-md text-primary"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              arrow_back
            </span>
            <span>Back</span>
          </Link>
          <div className="flex items-center gap-gutter-md">
            <h1 className="font-headline text-headline-md text-on-surface">How to Use FAMILIAR</h1>
            <Link
              href="/login"
              className="min-h-[40px] px-gutter-md bg-primary text-on-primary rounded-full font-label text-label-md inline-flex items-center justify-center"
            >
              Sign In
            </Link>
          </div>
        </header>

        {/* Account & Device Overview */}
        <section className="bg-tertiary-container rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-primary">Overview</span>
          <h2 className="font-headline text-headline-md text-on-tertiary-container">
            How Accounts &amp; Devices Work
          </h2>
          <p className="font-body text-body-md text-on-tertiary-container text-pretty">
            <strong>Caregivers</strong> create an email/password account and set up family profiles,
            photos, voice messages, Memory Moments, and reminders.{" "}
            <strong>Patients never manage accounts</strong>—you sign into the patient&apos;s phone
            or tablet once via <em>Patient Device</em> and it stays locked from accidental edits.
          </p>
        </section>

        {/* 3 Core Steps (single column on mobile, 3-column on desktop) */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-md">
          <article className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-lg flex flex-col gap-gutter-sm">
            <span className="font-label text-label-sm text-primary">Step 1</span>
            <h2 className="font-headline text-headline-md text-on-surface">Caregiver Setup</h2>
            <p className="font-body text-body-md text-on-surface-muted text-pretty">
              Create a caregiver account, set a 4–6 digit PIN (and optional biometric passkey), add
              family photos, record voice messages, curate Memory Moments, and schedule daily
              reminders.
            </p>
          </article>

          <article className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-lg flex flex-col gap-gutter-sm">
            <span className="font-label text-label-sm text-primary">Step 2</span>
            <h2 className="font-headline text-headline-md text-on-surface">Pair Patient Device</h2>
            <p className="font-body text-body-md text-on-surface-muted text-pretty">
              Sign in on the Patient Device tab to pair your loved one&apos;s phone or tablet. The
              caregiver session token is dropped immediately so Patient Mode stays protected.
            </p>
          </article>

          <article className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-lg flex flex-col gap-gutter-sm">
            <span className="font-label text-label-sm text-primary">Step 3</span>
            <h2 className="font-headline text-headline-md text-on-surface">Daily Patient Use</h2>
            <p className="font-body text-body-md text-on-surface-muted text-pretty">
              Tap &ldquo;Who is this?&rdquo; to check faces, listen to Familiar Voices or a 1-tap
              Calm Reassurance note, browse Memory Moments, acknowledge reminders, or tap &ldquo;I
              Need Help&rdquo; to call family.
            </p>
          </article>
        </section>

        {/* Detailed Feature Breakdown + Safety */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          <div className="bg-surface-elevated rounded-md border border-outline-variant divide-y divide-outline-variant overflow-hidden">
            <div className="p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-primary">Face Recognition</span>
              <p className="font-body text-body-sm text-on-surface-muted">
                Returns strictly Match, Unknown, Uncertain, No Face, or Poor Quality—never guesses a
                name. Works alongside offline Trusted People cards.
              </p>
            </div>
            <div className="p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-primary">
                Familiar Voices &amp; Drop-Ins
              </span>
              <p className="font-body text-body-sm text-on-surface-muted">
                Clearly labelled &ldquo;Recorded voice message&rdquo; so it is never confused with a
                live call, with instant SSE remote Drop-Ins and an always-visible Stop button.
              </p>
            </div>
            <div className="p-gutter-md flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-primary">
                Day Clock &amp; Memory Moments
              </span>
              <p className="font-body text-body-sm text-on-surface-muted">
                Displays day, time of day, and calm grounding text (&ldquo;You are safe at
                home&rdquo;), plus warm Digital Life Story cards without any stressful quizzing.
              </p>
            </div>
          </div>

          <aside className="bg-secondary-container rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
            <div className="flex items-center gap-gutter-xs text-on-secondary-container">
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                verified_user
              </span>
              <h2 className="font-headline text-headline-sm">Safety &amp; Privacy Commitments</h2>
            </div>
            <ul className="list-disc pl-5 space-y-2 font-body text-body-sm text-on-secondary-container">
              <li>Only verified face matches reveal a person&apos;s name.</li>
              <li>Patient tokens receive 403 Forbidden on every caregiver endpoint.</li>
              <li>Caregiver private notes never leave caregiver endpoints.</li>
              <li>Raw camera scans and voice command clips are discarded after inference.</li>
              <li>Tapping &ldquo;Got it&rdquo; on a reminder never claims medication intake.</li>
              <li>Not a medical diagnostic tool or emergency 911 / 112 replacement.</li>
            </ul>
          </aside>
        </section>

        <footer className="pt-gutter-sm text-center">
          <p className="font-body text-body-sm text-on-surface-muted">
            Not a diagnostic or emergency service.
          </p>
        </footer>
      </div>
    </div>
  );
}
