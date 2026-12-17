"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

const WHO_OPTIONS = [
  { value: "parent", title: "Parent", subtitle: "Mother or father" },
  { value: "grandparent", title: "Grandparent", subtitle: "Dadaji, Dadi, Nana, or Nani" },
  { value: "spouse", title: "Spouse or Partner", subtitle: "Husband, wife, or life partner" },
  { value: "self", title: "Myself", subtitle: "Personal memory & routine support" },
];

const FOCUS_OPTIONS = [
  {
    value: "faces",
    title: "Recognizing family faces",
    subtitle: "Camera check & trusted people cards",
  },
  {
    value: "voices",
    title: "Hearing familiar voices",
    subtitle: "Recorded notes & live voice drop-ins",
  },
  {
    value: "reminders",
    title: "Gentle daily reminders",
    subtitle: "Hydration, meals & calm routine prompts",
  },
  {
    value: "help",
    title: "One-tap help call",
    subtitle: "Call a family caregiver directly",
  },
];

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [relationshipRole, setRelationshipRole] = useState("parent");
  const [patientName, setPatientName] = useState("Dadaji");
  const [language, setLanguage] = useState<"en" | "hi">("en");
  const [primaryFocus, setPrimaryFocus] = useState("faces");

  const totalSteps = 4;

  function finishOnboarding() {
    const params = new URLSearchParams({
      signup: "1",
      name: patientName.trim() || "Dadaji",
      lang: language,
      focus: primaryFocus,
      role: relationshipRole,
    });
    router.push(`/login?${params.toString()}`);
  }

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col">
      <div className="w-full max-w-4xl mx-auto px-gutter-md sm:px-gutter-lg py-gutter-md sm:py-gutter-lg flex-1 flex flex-col justify-between gap-gutter-lg">
        {/* Top Progress Header */}
        <header className="flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            {step === 1 ? (
              <Link
                href="/"
                className="inline-flex items-center gap-gutter-xs min-h-[40px] font-label text-label-md text-primary"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  arrow_back
                </span>
                <span>Welcome</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                className="inline-flex items-center gap-gutter-xs min-h-[40px] font-label text-label-md text-primary"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  arrow_back
                </span>
                <span>Back</span>
              </button>
            )}

            <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
              {step} of {totalSteps}
            </span>

            <Link
              href="/login?signup=1"
              className="inline-flex items-center min-h-[40px] font-label text-label-md text-on-surface-muted hover:text-on-surface"
            >
              Skip
            </Link>
          </div>

          <div className="w-full h-1.5 bg-surface-elevated rounded-full overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-150"
              style={{ width: `${(step / totalSteps) * 100}%` }}
            />
          </div>
        </header>

        {/* Responsive Main: single column on mobile, calm side-by-side preview on desktop */}
        <main className="flex-1 grid grid-cols-1 md:grid-cols-[1.2fr_0.8fr] gap-gutter-lg items-center my-auto">
          <div className="flex flex-col gap-gutter-md">
            {step === 1 && (
              <section className="flex flex-col gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <h1 className="font-headline text-headline-lg text-on-surface text-balance">
                    Who are you setting this up for?
                  </h1>
                  <p className="font-body text-body-md text-on-surface-muted">
                    We will tailor the home screen and reminders for them.
                  </p>
                </div>

                <div className="bg-surface-elevated rounded-md border border-outline-variant divide-y divide-outline-variant overflow-hidden">
                  {WHO_OPTIONS.map((opt) => {
                    const active = relationshipRole === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setRelationshipRole(opt.value);
                          if (opt.value === "grandparent" && patientName === "Dadaji") {
                            setPatientName("Dadaji");
                          }
                        }}
                        className={`w-full p-gutter-md flex items-center justify-between gap-gutter-md text-left transition-colors ${
                          active ? "bg-tertiary-container" : "hover:bg-surface-cream"
                        }`}
                      >
                        <div className="flex flex-col">
                          <span className="font-headline text-headline-sm text-on-surface">
                            {opt.title}
                          </span>
                          <span className="font-body text-body-sm text-on-surface-muted">
                            {opt.subtitle}
                          </span>
                        </div>
                        <span
                          className={`material-symbols-outlined text-[22px] ${
                            active ? "text-primary" : "text-outline"
                          }`}
                          aria-hidden="true"
                        >
                          {active ? "check_circle" : "radio_button_unchecked"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {step === 2 && (
              <section className="flex flex-col gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <h1 className="font-headline text-headline-lg text-on-surface text-balance">
                    What should we call them?
                  </h1>
                  <p className="font-body text-body-md text-on-surface-muted">
                    Used for warm greetings like &ldquo;Hello, Dadaji&rdquo;.
                  </p>
                </div>

                <div className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-md flex flex-col gap-gutter-md">
                  <div className="flex flex-col gap-gutter-xs">
                    <label
                      htmlFor="survey-name"
                      className="font-label text-label-sm text-on-surface-muted"
                    >
                      Preferred Name
                    </label>
                    <input
                      id="survey-name"
                      type="text"
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      placeholder="e.g., Dadaji, Mom, Dadi"
                      className="min-h-[52px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-headline text-headline-sm text-on-surface"
                    />
                  </div>

                  <div className="flex flex-wrap gap-gutter-xs">
                    {["Dadaji", "Dadi", "Mom", "Papa"].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setPatientName(preset)}
                        className={`min-h-[40px] px-gutter-md rounded-full font-label text-label-sm transition-colors ${
                          patientName === preset
                            ? "bg-primary text-on-primary"
                            : "bg-surface text-on-surface hover:bg-tertiary-container"
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {step === 3 && (
              <section className="flex flex-col gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <h1 className="font-headline text-headline-lg text-on-surface text-balance">
                    Which language feels most natural?
                  </h1>
                  <p className="font-body text-body-md text-on-surface-muted">
                    You can switch languages anytime in Settings.
                  </p>
                </div>

                <div className="bg-surface-elevated rounded-md border border-outline-variant divide-y divide-outline-variant overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setLanguage("en")}
                    className={`w-full p-gutter-md flex items-center justify-between gap-gutter-md text-left transition-colors ${
                      language === "en" ? "bg-tertiary-container" : "hover:bg-surface-cream"
                    }`}
                  >
                    <div className="flex flex-col">
                      <span className="font-headline text-headline-sm text-on-surface">
                        English (en)
                      </span>
                      <span className="font-body text-body-sm text-on-surface-muted">
                        Large clear text &amp; calm voice
                      </span>
                    </div>
                    <span
                      className={`material-symbols-outlined text-[22px] ${
                        language === "en" ? "text-primary" : "text-outline"
                      }`}
                      aria-hidden="true"
                    >
                      {language === "en" ? "check_circle" : "radio_button_unchecked"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLanguage("hi")}
                    className={`w-full p-gutter-md flex items-center justify-between gap-gutter-md text-left transition-colors ${
                      language === "hi" ? "bg-tertiary-container" : "hover:bg-surface-cream"
                    }`}
                  >
                    <div className="flex flex-col">
                      <span className="font-headline text-headline-sm text-on-surface">
                        हिन्दी — Hindi (hi)
                      </span>
                      <span className="font-body text-body-sm text-on-surface-muted">
                        बड़े अक्षर और शांत आवाज़
                      </span>
                    </div>
                    <span
                      className={`material-symbols-outlined text-[22px] ${
                        language === "hi" ? "text-primary" : "text-outline"
                      }`}
                      aria-hidden="true"
                    >
                      {language === "hi" ? "check_circle" : "radio_button_unchecked"}
                    </span>
                  </button>
                </div>
              </section>
            )}

            {step === 4 && (
              <section className="flex flex-col gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <h1 className="font-headline text-headline-lg text-on-surface text-balance">
                    What matters most right now?
                  </h1>
                  <p className="font-body text-body-md text-on-surface-muted">
                    We will highlight this first after you sign up.
                  </p>
                </div>

                <div className="bg-surface-elevated rounded-md border border-outline-variant divide-y divide-outline-variant overflow-hidden">
                  {FOCUS_OPTIONS.map((opt) => {
                    const active = primaryFocus === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setPrimaryFocus(opt.value)}
                        className={`w-full p-gutter-md flex items-center justify-between gap-gutter-md text-left transition-colors ${
                          active ? "bg-tertiary-container" : "hover:bg-surface-cream"
                        }`}
                      >
                        <div className="flex flex-col">
                          <span className="font-headline text-headline-sm text-on-surface">
                            {opt.title}
                          </span>
                          <span className="font-body text-body-sm text-on-surface-muted">
                            {opt.subtitle}
                          </span>
                        </div>
                        <span
                          className={`material-symbols-outlined text-[22px] ${
                            active ? "text-primary" : "text-outline"
                          }`}
                          aria-hidden="true"
                        >
                          {active ? "check_circle" : "radio_button_unchecked"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </div>

          {/* Live Patient Home Greeting Preview (adds balanced multi-column desktop framing) */}
          <aside className="hidden md:flex bg-surface-elevated rounded-md border border-outline-variant p-gutter-lg flex-col gap-gutter-md">
            <span className="font-label text-label-sm text-primary">Live Patient Preview</span>
            <div className="rounded-md bg-surface p-gutter-md flex flex-col gap-gutter-sm">
              <span className="font-label text-label-sm text-on-surface-muted">FAMILIAR · Online</span>
              <p className="font-headline text-headline-md text-on-surface">
                {language === "hi"
                  ? `नमस्ते, ${patientName || "दादाजी"}`
                  : `Hello, ${patientName || "Dadaji"}`}
              </p>
              <div className="rounded-sm bg-tertiary-container px-gutter-sm py-gutter-xs font-body text-body-sm text-on-tertiary-container">
                {language === "hi" ? "आप घर पर सुरक्षित हैं" : "You are safe at home"}
              </div>
            </div>
            <div className="rounded-md bg-primary text-on-primary p-gutter-md flex items-center justify-between">
              <div>
                <p className="font-headline text-headline-sm">
                  {language === "hi" ? "यह कौन हैं?" : "Who is this?"}
                </p>
                <p className="font-body text-body-sm opacity-90">
                  {language === "hi" ? "कैमरे से चेहरा पहचानें" : "Check a face with camera"}
                </p>
              </div>
              <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
                photo_camera
              </span>
            </div>
            <p className="font-body text-body-sm text-on-surface-muted">
              Next: create your caregiver sign-in so only you can edit profiles, voices, and
              reminders.
            </p>
          </aside>
        </main>

        {/* Bottom Action */}
        <footer className="flex flex-col sm:flex-row sm:justify-end gap-gutter-sm">
          {step < totalSteps ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(totalSteps, s + 1))}
              className="w-full sm:w-auto sm:min-w-[240px] min-h-[52px] px-gutter-xl bg-primary text-on-primary rounded-full font-label text-label-lg flex items-center justify-center gap-gutter-xs"
            >
              <span>Continue</span>
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={finishOnboarding}
              className="w-full sm:w-auto sm:min-w-[280px] min-h-[52px] px-gutter-xl bg-primary text-on-primary rounded-full font-label text-label-lg flex items-center justify-center gap-gutter-xs"
            >
              <span>Create Caregiver Account</span>
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
