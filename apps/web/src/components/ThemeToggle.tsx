"use client";

import { AppIcon } from "@/components/AppIcon";
import { useClientSnapshot } from "@/lib/clientHooks";

const THEME_STORAGE_KEY = "memocare_theme";

function readIsDark(): boolean {
  if (typeof window === "undefined") return false;
  const saved = localStorage.getItem(THEME_STORAGE_KEY);
  if (saved === "dark") return true;
  if (saved === "light") return false;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const isDark = useClientSnapshot(() => {
    const dark = readIsDark();
    document.documentElement.classList.toggle("dark", dark);
    return dark;
  }, false);

  const toggle = () => {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem(THEME_STORAGE_KEY, next ? "dark" : "light");
    window.dispatchEvent(new Event("memocare:theme-change"));
    window.dispatchEvent(new Event("storage"));
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Light Sanctuary" : "Midnight Sanctuary"}
      className={`inline-flex items-center justify-center gap-1.5 min-h-[42px] bg-surface-elevated border border-outline-variant rounded-full font-label text-label-sm text-on-surface card-interactive shrink-0 ${
        compact ? "w-11 px-0" : "px-3.5"
      }`}
    >
      <AppIcon
        name={isDark ? "sun" : "moon"}
        className={`text-[18px] ${isDark ? "text-secondary" : "text-primary"}`}
      />
      {!compact && <span className="hidden sm:inline">{isDark ? "Light" : "Dark"}</span>}
    </button>
  );
}
