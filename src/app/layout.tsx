import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE } from "@/lib/site-brand";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { SiteAnalytics } from "@/components/SiteAnalytics";
import { GlobalPendingIndicator } from "@/components/GlobalPendingIndicator";
import "./globals.css";
import "./theme.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { THEME_BOOTSTRAP } from "@/lib/theme";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://sv-match-log-web.vercel.app").replace(/\/$/, "");
const GOOGLE_SITE_VERIFICATION = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;

export const metadata: Metadata = {
  referrer: "strict-origin",
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} | シャドバWBの${SITE_TAGLINE}`,
    template: `%s | ${SITE_NAME}`
  },
  description: SITE_DESCRIPTION,
  openGraph: {
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    siteName: SITE_NAME,
    locale: "ja_JP",
    type: "website",
    images: [
      {
        url: "/icon/sv-match-log-icon.png",
        width: 512,
        height: 512,
        alt: SITE_NAME
      }
    ]
  },
  twitter: {
    card: "summary",
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    images: ["/icon/sv-match-log-icon.png"]
  },
  verification: GOOGLE_SITE_VERIFICATION
    ? {
        google: GOOGLE_SITE_VERIFICATION
      }
    : undefined,
  other: {
    "google-adsense-account": "ca-pub-7294013356811928"
  },
  icons: {
    icon: "/icon/sv-match-log-icon.png",
    apple: "/icon/sv-match-log-icon.png"
  }
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="ja" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }} /></head>
      <body>
        <Suspense fallback={null}>
          <GlobalPendingIndicator />
        </Suspense>
        <ThemeProvider>{children}</ThemeProvider>
        <SiteAnalytics />
      </body>
    </html>
  );
}
