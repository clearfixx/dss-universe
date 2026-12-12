import type { Metadata } from "next";

import { AppProviders } from "@/components/providers/app-providers";
import { siteConfig } from "@/config/site.config";
import { PresenceBeacon } from "@/features/presence/presence-beacon";
import { DssIntlProvider } from "@/i18n/dss-intl-provider";
import { getDssRuntime } from "@/i18n/dss-runtime.server";

import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: "DSS Universe",
  description: "Build. Share. Inspire.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const payload = await getDssRuntime();
  return (
    <html lang={payload.locale} className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans">
        <DssIntlProvider payload={payload}>
          <AppProviders>{children}</AppProviders>
          <PresenceBeacon />
        </DssIntlProvider>
      </body>
    </html>
  );
}
