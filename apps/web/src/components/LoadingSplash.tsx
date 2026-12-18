import Image from "next/image";

type Props = {
  tagline?: string;
  statusText?: string;
};

export function LoadingSplash({
  tagline = "Your warm family memory companion",
  statusText = "Preparing your family circle",
}: Props) {
  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col items-center justify-between max-w-md md:max-w-4xl mx-auto px-6 sm:px-8 py-8 sm:py-10 text-center">
      <div className="h-6 sm:h-8" aria-hidden="true" />

      {/* Center Animated Brand Mark & Wordmark (Stitch MobileBasicLoading & DesktopLoading) */}
      <main className="flex flex-col items-center gap-6 sm:gap-8">
        <div className="relative w-44 h-44 sm:w-56 sm:h-56 flex items-center justify-center">
          <span
            className="halo-ring absolute inset-0 rounded-full bg-tertiary-container"
            aria-hidden="true"
          />
          <span
            className="halo-ring absolute inset-3 rounded-full border border-primary/20"
            style={{ animationDelay: "0.4s" }}
            aria-hidden="true"
          />
          <Image
            src="/logo.png"
            alt="MemoCare"
            width={176}
            height={176}
            priority
            className="relative w-32 h-32 sm:w-44 sm:h-44 rounded-full object-cover shadow-md border-4 border-surface-elevated"
          />
        </div>

        <div className="wordmark-enter flex flex-col items-center gap-1.5">
          <h1 className="font-headline text-editorial-display text-primary">MemoCare</h1>
          <p className="font-body text-body-md sm:text-body-lg text-on-surface-muted text-pretty">
            {tagline}
          </p>
        </div>

        {/* Smooth Animated Loading Bar */}
        <div className="w-64 sm:w-72 flex flex-col items-center gap-3 pt-2">
          <div
            className="w-full h-2 rounded-full bg-tertiary-container overflow-hidden"
            role="progressbar"
            aria-label="Loading MemoCare"
          >
            <div className="progress-runner w-1/2 h-full rounded-full bg-primary" />
          </div>
          <div className="inline-flex items-center gap-2 text-on-surface-muted">
            <span className="font-label text-label-md">{statusText}</span>
            <span className="inline-flex items-center gap-1" aria-hidden="true">
              <span className="dot-1 w-1.5 h-1.5 rounded-full bg-primary" />
              <span className="dot-2 w-1.5 h-1.5 rounded-full bg-primary" />
              <span className="dot-3 w-1.5 h-1.5 rounded-full bg-primary" />
            </span>
          </div>
        </div>
      </main>

      <footer className="flex flex-col items-center gap-1">
        <p className="font-body text-body-sm text-on-surface-muted">
          Private to your family circle · Not a diagnostic or emergency service
        </p>
      </footer>
    </div>
  );
}
