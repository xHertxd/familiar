import type { Metadata } from "next";
import { JetBrains_Mono, Montserrat, Plus_Jakarta_Sans } from "next/font/google";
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

const montserratBlack = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
  weight: ["900"],
});

export const metadata: Metadata = {
  title: "MemoCare — Assistive Memory & Routine Companion",
  description:
    "A calm memory companion for the people you love. Recognize family faces, hear familiar voices, and follow gentle daily routines.",
  manifest: "/manifest.webmanifest",
};

const THEME_INIT_SCRIPT = `(function(){try{if(localStorage.getItem("memocare_theme")==="dark"){document.documentElement.classList.add("dark");}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${jetbrainsMono.variable} ${montserratBlack.variable} h-full antialiased`}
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
