import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { PwaRegistrar } from "@/components/PwaRegistrar";
import { SessionBridge } from "@/components/SessionBridge";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  weight: ["500"],
});

export const metadata: Metadata = {
  title: "MemoCare — Assistive Memory & Routine Companion",
  description:
    "A calm memory companion for the people you love. Recognize family faces, hear familiar voices, and follow gentle daily routines.",
  manifest: "/manifest.webmanifest",
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("memocare_theme");if(t==="dark"||(!t&&window.matchMedia&&window.matchMedia("(prefers-color-scheme:dark)").matches)){document.documentElement.classList.add("dark");}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full bg-surface text-on-surface font-body flex flex-col">
        <PwaRegistrar />
        <SessionBridge />
        {children}
      </body>
    </html>
  );
}
