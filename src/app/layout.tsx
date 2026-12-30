import type { Metadata, Viewport } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ModeBanner } from "@/components/mode-banner";
import { ThemeScript } from "@/components/theme-script";
import { getRuntimeConfig, getRuntimeStatus } from "@/lib/env";

// Runtime configuration (mock vs live integrations) is read per request so
// env changes and serverless cold starts are always reflected accurately.
export const dynamic = "force-dynamic";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  display: "swap",
  style: ["normal", "italic"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: {
    default: "Payanam â€” Unga payanam, engal plan",
    template: "%s Â· Payanam",
  },
  description:
    "Unga payanam, engal plan. Turn your dates, budget and travel style into a day-by-day itinerary with a map and budget breakdown.",
  applicationName: "Payanam",
  keywords: ["AI trip planner", "itinerary generator", "travel planner", "trip budget", "India travel"],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#111111" },
  ],
};

// Marks scroll-reveal elements that are inside the first viewport before the
// first paint so they can fade in without flashing, while everything below
// the fold stays visible by default (print, full-page capture, no-JS).
const REVEAL_BOOT_SCRIPT = `(function(){try{if(!("IntersectionObserver" in window)||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;var h=window.innerHeight;var n=document.querySelectorAll("[data-reveal]");for(var i=0;i<n.length;i++){var r=n[i].getBoundingClientRect();if(r.top<h&&r.bottom>0)n[i].setAttribute("data-reveal-hidden","");}}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const config = getRuntimeConfig();
  const status = getRuntimeStatus(config);

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${playfair.variable} h-full`}
    >
      <head>
        <ThemeScript />
      </head>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <a href="#main-content" className="skip-link print:hidden">
          Skip to content
        </a>
        <Providers mockAuth={config.mock} status={status}>
          <ModeBanner status={status} />
          <Navbar />
          <main id="main-content" tabIndex={-1} className="flex flex-1 flex-col outline-none">
            {children}
          </main>
          <Footer />
        </Providers>
        <script dangerouslySetInnerHTML={{ __html: REVEAL_BOOT_SCRIPT }} />
      </body>
    </html>
  );
}

