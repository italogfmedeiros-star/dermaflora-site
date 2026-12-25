import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { JsonLd } from "@/components/seo/JsonLd";
import { organizationJsonLd, websiteJsonLd, pharmacyJsonLd, SITE_URL } from "@/lib/seo";
import { LanguageProvider } from "@/lib/i18n/LanguageContext";
import { LoadingOverlayProvider } from "@/components/loading/LoadingOverlayProvider";
import { BranchWidget } from "@/components/BranchWidget";
import { AnalyticsConsent } from "@/components/analytics/AnalyticsConsent";

// Fontes no repositório, e não via next/font/google: o download durante o
// build falhava de vez em quando e derrubava o deploy na Vercel.
const manrope = localFont({
  src: "./fonts/manrope-latin.woff2",
  variable: "--font-manrope",
  weight: "200 800",
  display: "swap",
});

const workSans = localFont({
  src: "./fonts/work-sans-latin.woff2",
  variable: "--font-work-sans",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Dermaflora Farmácia de Manipulação | Fórmulas sob medida há 45 anos",
  description:
    "Fórmulas magistrais, dermocosmética e nutrição personalizadas para você. Há 45 anos cuidando de saúde, beleza e bem-estar com ciência e atenção em cada detalhe.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${manrope.variable} ${workSans.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-df-bg text-df-ink-900">
        <JsonLd data={[organizationJsonLd(), websiteJsonLd(), ...pharmacyJsonLd()]} />
        <LanguageProvider>
          <LoadingOverlayProvider>
            {children}
            <BranchWidget />
          </LoadingOverlayProvider>
          <AnalyticsConsent />
        </LanguageProvider>
      </body>
    </html>
  );
}
