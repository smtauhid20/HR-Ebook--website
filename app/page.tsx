import LandingView from "@/components/LandingView";
import { getLanding, getSite } from "@/lib/content";
import { computePrice } from "@/lib/pricing";

export const revalidate = 60; // admin saves also call revalidatePath('/')

export default async function Home() {
  const [L, S] = await Promise.all([getLanding(), getSite()]);
  const p = computePrice(S.product);
  // SEO: Product structured data (price comes from the same pricing logic)
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Book",
    name: S.product.title,
    author: { "@type": "Person", name: L.author.name },
    inLanguage: "bn",
    bookFormat: "https://schema.org/EBook",
    description: S.description,
    offers: { "@type": "Offer", price: p.current, priceCurrency: "BDT", availability: "https://schema.org/InStock" },
  };
  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <LandingView L={L} S={S} />
    </main>
  );
}
