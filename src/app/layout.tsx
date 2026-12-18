import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "@/components/arc/foundation.css";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { MotionProvider } from "@/components/MotionProvider";

const geistSans = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "TrendRadar — Signal Intelligence",
    template: "%s · TrendRadar",
  },
  description:
    "Social listening and early-momentum discovery platform with explainable trend scoring, modular source adapters, and grounded intelligence briefs.",
};

export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#0c0e12",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body className="bg-canvas font-sans text-ink antialiased">
        <MotionProvider>
          <AppShell>{children}</AppShell>
        </MotionProvider>
      </body>
    </html>
  );
}
