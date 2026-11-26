import type { Metadata, Viewport } from "next";
import { Lato, Montserrat } from "next/font/google";
import { site } from "@/content/site";
import { baseOpenGraph } from "@/lib/seo/metadata";
import "./globals.css";

const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
});

const lato = Lato({
  variable: "--font-lato",
  subsets: ["latin"],
  weight: ["300", "400", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: `${site.name} — ${site.tagline} | Saint-Malo`,
    template: `%s | ${site.name}`,
  },
  description: site.description,
  applicationName: site.name,
  // Avant le lancement, aucune page n'est indexée (voir site.launched)
  ...(site.launched ? {} : { robots: { index: false, follow: false } }),
  openGraph: baseOpenGraph,
  icons: {
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: "REFIT",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#0d0e0f",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${montserrat.variable} ${lato.variable} h-full`} suppressHydrationWarning>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
