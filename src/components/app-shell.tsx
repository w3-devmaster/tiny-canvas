"use client";
import dynamic from "next/dynamic";
import { STRINGS } from "@/i18n/strings";

/** Canvas, IndexedDB and preferences exist only in the browser, so the studio is not prerendered. */
const Studio = dynamic(() => import("./studio"), {
  ssr: false,
  loading: () => <p className="grid h-dvh place-items-center text-xl" role="status">{STRINGS.th.loading}</p>,
});

export function AppShell() {
  return <Studio />;
}
