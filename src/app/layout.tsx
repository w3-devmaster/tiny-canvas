import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource/mali/thai-500.css";
import "@fontsource/mali/latin-500.css";
import "@fontsource/mali/thai-700.css";
import "@fontsource/mali/latin-700.css";
import { APP, BASE_PATH } from "@/config/app";
import "./globals.css";

export const metadata: Metadata = {
  title: APP.name,
  description: APP.description,
  applicationName: APP.name,
  appleWebApp: { capable: true, title: APP.shortName, statusBarStyle: "default" },
  icons: { icon: `${BASE_PATH}/icons/favicon.png`, apple: `${BASE_PATH}/icons/apple-touch-icon.png` },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: APP.themeColor };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="th"><body>{children}</body></html>;
}
