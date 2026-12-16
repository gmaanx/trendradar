import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import "@/components/arc/foundation.css";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { MotionProvider } from "@/components/MotionProvider";

const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-sans",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "TrendRadar — Emerging Trend Intelligence",
    template: "%s · TrendRadar",
  },
  description:
    "Social listening and early-momentum discovery platform with explainable trend scoring, modular source adapters, and grounded intelligence briefs.",
};

export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#0b0d0f",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="dark"
      className={`${plexSans.variable} ${plexMono.variable}`}
    >
      <body className="bg-canvas font-sans text-ink antialiased">
        <MotionProvider>
          <AppShell>{children}</AppShell>
        </MotionProvider>
      </body>
    </html>
  );
}
