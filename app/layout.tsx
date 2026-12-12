import type { Metadata } from "next";
import { Hind_Siliguri } from "next/font/google";
import "./globals.css";
import { getSite } from "@/lib/content";

const bn = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-bn",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSite();
  const title = `${s.product.title} — ${s.product.subtitle}`;
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || s.siteUrl),
    title: { default: title, template: `%s | ${s.siteName}` },
    description: s.description,
    openGraph: { title, description: s.description, type: "website", locale: "bn_BD", siteName: s.siteName },
    twitter: { card: "summary_large_image", title, description: s.description },
    robots: { index: true, follow: true },
    ...(s.faviconUrl ? { icons: { icon: s.faviconUrl } } : {}),
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn" className={bn.variable}>
      <body>{children}</body>
    </html>
  );
}
