"use client";
import { useEffect, useMemo, useState } from "react";
import type { Landing, Site } from "@/lib/content";
import { computePrice, taka, toBn } from "@/lib/pricing";
import OrderModal from "./OrderModal";

function useCountdown(end: string | null) {
  const [ms, setMs] = useState<number | null>(null);
  useEffect(() => {
    if (!end) return setMs(null);
    const tick = () => setMs(Math.max(0, new Date(end).getTime() - Date.now()));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [end]);
  return ms;
}

export default function LandingView({ L, S }: { L: Landing; S: Site }) {
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);
  // Before hydration use a far-past date => same result on server & client first paint
  const price = useMemo(() => computePrice(S.product, now ?? new Date()), [S.product, now]);
  const ms = useCountdown(price.offerActive ? price.offerEnd : null);
  const show = () => setOpen(true);
  const wa = `https://wa.me/${S.whatsappNumber}?text=${encodeURIComponent(S.whatsappWelcome)}`;
  const reviews = L.testimonials.items as { name: string; text: string }[];

  return (
    <>
      <nav className="sticky top-0 z-50 bg-navy/95 text-white backdrop-blur">
        <div className="wrap flex h-16 items-center justify-between">
          <b className="flex items-center gap-2 text-lg">
            {S.logoUrl
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={S.logoUrl} alt={S.siteName} className="h-8 w-auto" />
              : "📘"} {S.siteName}</b>
          <button onClick={show} className="rounded-lg bg-cta px-4 py-1.5 text-[15px] font-bold hover:bg-teal">অর্ডার করুন</button>
        </div>
      </nav>

      {/* HERO */}
      <header className="bg-gradient-to-br from-navy via-[#1d3a6b] to-brand py-14 text-white md:py-20">
        <div className="wrap grid items-center gap-12 md:grid-cols-[1.15fr_.85fr]">
          <div>
            <span className="mb-4 inline-block rounded-full bg-white/10 px-3.5 py-1 text-sm">{L.hero.tag}</span>
            <h1 className="mb-4 text-[2rem] font-bold leading-tight md:text-5xl">{L.hero.headline}</h1>
            <p className="max-w-xl text-lg text-blue-100">{L.hero.subheadline}</p>
            <div className="my-5 flex flex-wrap gap-2">
              {L.hero.chips.map((c) => <span key={c} className="rounded-lg border border-white/20 bg-white/10 px-3 py-1 text-sm">{c}</span>)}
            </div>
            <div className="mb-5 flex flex-wrap items-baseline gap-3.5">
              <span className="text-5xl font-bold">{taka(price.current)}</span>
              {price.offerActive && <>
                <s className="text-2xl text-blue-200">{taka(price.regular)}</s>
                <span className="rounded-lg bg-teal px-3 py-0.5 text-sm">{toBn(price.percent)}% ছাড় · সাশ্রয় {taka(price.saving)}</span>
              </>}
            </div>
            <button onClick={show} className="btn">{L.hero.ctaText} →</button>
            <a href="#inside" className="btn-ghost ml-2">{L.hero.secondaryText}</a>
          </div>
          <div className="justify-self-center max-md:order-first">
            {S.product.coverImage
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={S.product.coverImage} alt={S.product.title} className="w-72 rounded-xl shadow-2xl" />
              : <div className="flex aspect-[3/4.2] w-72 -rotate-2 flex-col justify-between rounded-r-2xl rounded-l-md border-l-[10px] border-white/20 bg-gradient-to-br from-teal to-navy p-7 shadow-[-14px_18px_0_rgba(0,0,0,.18),0_30px_60px_rgba(0,0,0,.45)]">
                  <small className="text-[11px] tracking-[.2em] text-white/80">PRACTICAL HR TRAINING MANUAL</small>
                  <div><h3 className="text-4xl font-bold leading-tight">HR Beginner Guide</h3><p className="text-sm text-white/90">{S.product.subtitle}</p></div>
                  <div className="border-t border-white/25 pt-2 text-sm">{L.author.name}</div>
                </div>}
          </div>
        </div>
      </header>

      {/* PROBLEM */}
      <section className="section bg-white"><div className="wrap">
        <div className="text-center"><span className="eyebrow">{L.problem.eyebrow}</span><h2 className="h2">{L.problem.title}</h2><p className="lead mx-auto">{L.problem.lead}</p></div>
        <div className="mt-9 grid gap-5 md:grid-cols-3">
          {L.problem.items.map((i) => <div key={i.title} className="card border-l-4 border-l-brand"><div className="text-3xl">{i.icon}</div><h3 className="mb-1 text-lg font-bold">{i.title}</h3><p className="text-muted">{i.text}</p></div>)}
        </div>
      </div></section>

      {/* SOLUTION */}
      <section className="section"><div className="wrap">
        <div className="text-center"><span className="eyebrow">{L.solution.eyebrow}</span><h2 className="h2">{L.solution.title}</h2><p className="lead mx-auto">{L.solution.lead}</p></div>
        <div className="mt-9 grid gap-5 md:grid-cols-2">
          {L.solution.items.map((i) => <div key={i.title} className="card"><h3 className="mb-1 text-lg font-bold">{i.title}</h3><p className="text-muted">{i.text}</p></div>)}
        </div>
      </div></section>

      {/* BENEFITS */}
      <section className="section bg-white"><div className="wrap">
        <div className="text-center"><span className="eyebrow">{L.benefits.eyebrow}</span><h2 className="h2">{L.benefits.title}</h2></div>
        <ul className="mx-auto mt-8 max-w-2xl">
          {L.benefits.items.map((b) => <li key={b} className="relative border-b border-dashed border-line py-3 pl-10"><span className="absolute left-0 top-3.5 grid h-6 w-6 place-items-center rounded-full bg-teal text-sm text-white">✓</span>{b}</li>)}
        </ul>
      </div></section>

      {/* INSIDE */}
      <section id="inside" className="section"><div className="wrap">
        <div className="text-center"><span className="eyebrow">{L.inside.eyebrow}</span><h2 className="h2">{L.inside.title}</h2>{L.inside.lead && <p className="lead mx-auto">{L.inside.lead}</p>}</div>
        <div className="mt-9 grid gap-3">
          {L.inside.chapters.map((c, i) => (
            <div key={c.title} className="card flex items-start gap-4 !p-4">
              <b className="grid h-11 w-11 min-w-11 place-items-center rounded-xl bg-navy text-white">{toBn(i + 1)}</b>
              <div><h3 className="text-lg font-bold">{c.title}</h3><p className="text-[15px] text-muted">{c.text}</p></div>
            </div>
          ))}
        </div>
      </div></section>

      {/* AUDIENCE */}
      <section className="section bg-white"><div className="wrap">
        <div className="text-center"><span className="eyebrow">{L.audience.eyebrow}</span><h2 className="h2">{L.audience.title}</h2></div>
        <div className="mt-9 grid gap-5 md:grid-cols-2">
          {L.audience.items.map((i) => <div key={i.title} className="card"><h3 className="mb-1 text-lg font-bold">{i.icon} {i.title}</h3><p className="text-muted">{i.text}</p></div>)}
        </div>
      </div></section>

      {/* WHY */}
      <section className="section"><div className="wrap">
        <div className="text-center"><span className="eyebrow">{L.why.eyebrow}</span><h2 className="h2">{L.why.title}</h2></div>
        <div className="mt-8 overflow-x-auto rounded-2xl shadow-sm">
          <table className="w-full min-w-[480px] border-collapse bg-white text-left">
            <thead><tr>{L.why.columns.map((c) => <th key={c} className="bg-navy px-4 py-3 font-semibold text-white">{c}</th>)}</tr></thead>
            <tbody>{L.why.rows.map((r) => <tr key={r[0]} className="border-b border-line"><td className="px-4 py-3 font-medium">{r[0]}</td><td className="px-4 py-3 font-semibold text-teal">{r[1]}</td><td className="px-4 py-3 text-muted">{r[2]}</td></tr>)}</tbody>
          </table>
        </div>
      </div></section>

      {/* AUTHOR */}
      <section className="section bg-white"><div className="wrap grid items-center gap-10 md:grid-cols-[220px_1fr]">
        {L.author.photo
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={L.author.photo} alt={L.author.name} className="mx-auto h-52 w-52 rounded-full object-cover" />
          : <div className="mx-auto grid h-52 w-52 place-items-center rounded-full bg-gradient-to-br from-teal to-navy text-6xl text-white">👤</div>}
        <div><span className="eyebrow">{L.author.eyebrow}</span><h2 className="h2">{L.author.name}</h2><p className="font-medium text-brand">{L.author.credentials}</p><p className="mt-2 text-muted">{L.author.bio}</p></div>
      </div></section>

      {/* REVIEWS — only real, approved reviews. Hidden when none. */}
      {reviews.length > 0 && (
        <section className="section"><div className="wrap">
          <div className="text-center"><span className="eyebrow">{L.testimonials.eyebrow}</span><h2 className="h2">{L.testimonials.title}</h2></div>
          <div className="mt-8 grid gap-5 md:grid-cols-3">{reviews.map((r) => <figure key={r.name} className="card"><blockquote>“{r.text}”</blockquote><figcaption className="mt-3 font-semibold">— {r.name}</figcaption></figure>)}</div>
        </div></section>
      )}

      {/* OFFER — hidden automatically when discount is off / expired */}
      {price.offerActive && (
        <section className="section bg-gradient-to-br from-navy to-brand text-white"><div className="wrap text-center">
          <span className="eyebrow !text-white/80">{L.offer.eyebrow}</span><h2 className="h2">{L.offer.title}</h2>
          <div className="mx-auto mt-8 max-w-xl rounded-3xl border border-white/25 bg-white/10 p-8">
            <s className="text-2xl text-blue-200">{taka(price.regular)}</s>
            <div className="text-6xl font-bold">{taka(price.current)}</div>
            <p>{toBn(price.percent)}% ছাড় · আপনার সাশ্রয় <b>{taka(price.saving)}</b></p>
            {ms !== null && (
              <div className="my-4 flex justify-center gap-2.5">
                {([["দিন", Math.floor(ms / 864e5)], ["ঘণ্টা", Math.floor(ms / 36e5) % 24], ["মিনিট", Math.floor(ms / 6e4) % 60], ["সেকেন্ড", Math.floor(ms / 1e3) % 60]] as [string, number][]).map(([l, v]) =>
                  <div key={l} className="min-w-[68px] rounded-xl bg-black/25 px-3 py-2"><b className="block text-2xl">{toBn(v)}</b><small className="text-xs text-blue-100">{l}</small></div>)}
              </div>
            )}
            <button onClick={show} className="btn">{L.offer.buttonText}</button>
          </div>
        </div></section>
      )}

      {/* FAQ */}
      <section className="section"><div className="wrap max-w-3xl">
        <div className="text-center"><span className="eyebrow">{L.faq.eyebrow}</span><h2 className="h2">{L.faq.title}</h2></div>
        <div className="mt-6">{L.faq.items.map((f) => <details key={f.q} className="card mt-3 !p-4"><summary className="cursor-pointer font-semibold">{f.q}</summary><p className="mt-2 text-muted">{f.a}</p></details>)}</div>
        <p className="mt-7 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-muted">⚖️ {L.faq.disclaimer}</p>
      </div></section>

      {/* FINAL CTA */}
      <section className="bg-navy py-16 text-center text-white"><div className="wrap">
        <h2 className="h2">{L.cta.title}</h2><p className="mb-6 text-blue-100">{L.cta.text}</p>
        <button onClick={show} className="btn">{L.cta.buttonText} · {taka(price.current)} →</button>
      </div></section>

      <footer className="bg-[#0f1c33] py-9 text-[15px] text-slate-400"><div className="wrap flex flex-wrap justify-between gap-4">
        <div><b className="text-white">{S.siteName}</b><br />© ২০২৬ {L.author.name}। সর্বস্বত্ব সংরক্ষিত।</div>
        <div>যোগাযোগ: {S.contactEmail}<br />{Object.entries(S.social ?? {}).filter(([, u]) => u).map(([k, u]) => <span key={k}><a href={u} target="_blank" rel="noopener noreferrer" className="capitalize underline">{k}</a> · </span>)}
          <a href="/privacy" className="underline">Privacy</a> · <a href="/refund" className="underline">Refund</a> · <a href="/terms" className="underline">Terms</a></div>
      </div></footer>

      <a href={wa} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp-এ মেসেজ করুন"
         className="fixed bottom-4 right-4 z-[60] flex items-center gap-2 rounded-full bg-[#25d366] px-5 py-3 font-bold text-white shadow-xl">💬 WhatsApp</a>

      <OrderModal open={open} onClose={() => setOpen(false)} productTitle={S.product.title}
        amountLabel={taka(price.current)} manual={S.manualPayment} autoEnabled={S.autoPaymentEnabled} />
    </>
  );
}
