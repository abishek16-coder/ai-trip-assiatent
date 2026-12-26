import type { Metadata, Viewport } from "next";
import { Fraunces, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { ModeBanner } from "@/components/mode-banner";
import { ThemeScript } from "@/components/theme-script";
import { getRuntimeConfig, getRuntimeStatus } from "@/lib/env";

// Runtime configuration (mock vs live integrations) is read per request so
// env changes and serverless cold starts are always reflected accurately.
export const dynamic = "force-dynamic";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Roamwise — AI Trip Planner",
    template: "%s · Roamwise",
  },
  description:
    "Turn your dates, budget and travel style into a day-by-day itinerary with a map and budget breakdown. Save it, share it and send a booking request.",
  applicationName: "Roamwise",
  keywords: ["AI trip planner", "itinerary generator", "travel planner", "trip budget", "India travel"],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f1e7" },
    { media: "(prefers-color-scheme: dark)", color: "#12201d" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const config = getRuntimeConfig();
  const status = getRuntimeStatus(config);

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${fraunces.variable} h-full`}
    >
      <head>
        <ThemeScript />
      </head>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <Providers mockAuth={config.mock} firebaseConfig={config.firebaseClient} status={status}>
          <ModeBanner status={status} />
          <Navbar />
          <main className="flex flex-1 flex-col">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
