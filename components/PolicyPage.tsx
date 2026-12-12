import Link from "next/link";
import policies from "@/content/policies.json";

type Key = "privacy" | "refund" | "terms";

export default function PolicyPage({ k }: { k: Key }) {
  const p = policies[k];
  return (
    <main className="wrap max-w-3xl py-14">
      <Link href="/" className="text-sm text-brand underline">← হোম</Link>
      <h1 className="mb-6 mt-3 text-3xl font-bold">{p.title}</h1>
      {p.sections.map((s) => (
        <section key={s.h} className="mb-5"><h2 className="text-xl font-semibold">{s.h}</h2><p className="text-muted">{s.p}</p></section>
      ))}
    </main>
  );
}
