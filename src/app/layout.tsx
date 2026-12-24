import type { Metadata, Viewport } from "next";
import { Noto_Serif, Roboto } from "next/font/google";
import { SITE_DESCRIPTION, SITE_TITLE } from "@/lib/i18n";
import "./globals.css";

// Roboto: the typeface of the verification pop-ups this work parodies. Self-hosted at build time by next/font.
const sans = Roboto({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-sans", display: "swap" });
// Noto Serif: only for the certificate.
const serif = Noto_Serif({ subsets: ["latin"], weight: ["400", "700"], style: ["normal", "italic"], variable: "--font-serif", display: "swap", preload: false });

// the public address of the work (used for absolute OGP and canonical URLs)
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://i-am-not-a-robot-jp.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  applicationName: SITE_TITLE,
  authors: [{ name: "makobouzu (Makoto Amano)", url: "https://www.mako-bouzu.com" }],
  creator: "makobouzu (Makoto Amano)",
  publisher: "makobouzu (Makoto Amano)",
  keywords: ["CAPTCHA", "bot detection", "media art", "web art", "makobouzu", "Makoto Amano"],
  category: "art",
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: "/",
    type: "website",
    siteName: SITE_TITLE,
    locale: "en_US",
    alternateLocale: ["ja_JP"],
  },
  twitter: { card: "summary_large_image", title: SITE_TITLE, description: SITE_DESCRIPTION },
  appleWebApp: { capable: true, title: SITE_TITLE, statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#f3f2ec",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" translate="no" className={`notranslate ${sans.variable} ${serif.variable}`}>
      {/* the work has its own English / Japanese switch; a browser translator rewrites text behind React and breaks the page */}
      <head>
        <meta name="google" content="notranslate" />
      </head>
      <body>{children}</body>
    </html>
  );
}
