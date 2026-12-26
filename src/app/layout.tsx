import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource/mali/thai-500.css";
import "@fontsource/mali/latin-500.css";
import "@fontsource/mali/thai-700.css";
import "@fontsource/mali/latin-700.css";
import { APP, BASE_PATH } from "@/config/app";
import "./globals.css";

/** Drawn by scripts/generate-og.mjs. */
const shareImage = { url: `${APP.url}og.png`, width: 1200, height: 630, type: "image/png", alt: APP.share.imageAlt };

export const metadata: Metadata = {
  title: APP.share.title,
  description: APP.share.description,
  alternates: { canonical: APP.url },
  openGraph: {
    type: "website", url: APP.url, siteName: APP.name, locale: "th_TH",
    title: APP.share.title, description: APP.share.description, images: [shareImage],
  },
  twitter: { card: "summary_large_image", title: APP.share.title, description: APP.share.description, images: [shareImage] },
  applicationName: APP.name,
  appleWebApp: { capable: true, title: APP.shortName, statusBarStyle: "default" },
  icons: { icon: `${BASE_PATH}/icons/favicon.png`, apple: `${BASE_PATH}/icons/apple-touch-icon.png` },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: APP.themeColor };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="th"><body>{children}</body></html>;
}
