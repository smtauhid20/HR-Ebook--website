"use client";
import { useEffect, useState } from "react";

type Props = {
  open: boolean;
  onClose: () => void;
  productTitle: string;
  amountLabel: string;
  manual: Record<string, string>;
  autoEnabled: boolean;
};

const METHODS = [
  { id: "bkash", label: "bKash", manual: true },
  { id: "nagad", label: "Nagad", manual: true },
  { id: "rocket", label: "Rocket", manual: true },
  { id: "card", label: "কার্ড", manual: false },
];

export default function OrderModal({ open, onClose, productTitle, amountLabel, manual, autoEnabled }: Props) {
  const [method, setMethod] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  if (!open) return null;
  const selected = METHODS.find((m) => m.id === method);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMsg(null);
    const f = new FormData(e.currentTarget);
    const body = {
      fullName: String(f.get("fullName") || "").trim(),
      mobile: String(f.get("mobile") || "").trim(),
      email: String(f.get("email") || "").trim(),
      method,
      trxId: String(f.get("trxId") || "").trim(),
    };
    if (body.fullName.length < 3) return setMsg({ ok: false, text: "অনুগ্রহ করে পূর্ণ নাম লিখুন।" });
    if (!/^(?:\+?88)?01[3-9]\d{8}$/.test(body.mobile)) return setMsg({ ok: false, text: "সঠিক মোবাইল নম্বর দিন (যেমন 01XXXXXXXXX)।" });
    if (!/^\S+@\S+\.\S+$/.test(body.email)) return setMsg({ ok: false, text: "সঠিক ইমেইল দিন।" });
    if (!method) return setMsg({ ok: false, text: "পেমেন্ট মেথড নির্বাচন করুন।" });
    if (selected?.manual && body.trxId.length < 6) return setMsg({ ok: false, text: "Transaction ID দিন।" });

    setBusy(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      setMsg({ ok: res.ok, text: data.message || (res.ok ? "অর্ডার গৃহীত হয়েছে।" : "কিছু ভুল হয়েছে, আবার চেষ্টা করুন।") });
      if (res.ok && data.redirect) window.location.href = data.redirect;
    } catch {
      setMsg({ ok: false, text: "নেটওয়ার্ক সমস্যা, আবার চেষ্টা করুন।" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-auto bg-navy/70 p-4"
         onClick={(e) => e.target === e.currentTarget && onClose()} role="dialog" aria-modal="true" aria-label="অর্ডার ফর্ম">
      <form onSubmit={submit} className="max-h-[94vh] w-full max-w-[520px] overflow-auto rounded-2xl bg-white p-6" noValidate>
        <h3 className="text-2xl font-bold">অর্ডার ফর্ম</h3>
        <p className="text-sm text-muted">{productTitle} — ইবুক (PDF)</p>

        <label className="mt-4 block text-sm font-semibold">পূর্ণ নাম</label>
        <input name="fullName" className="input" placeholder="আপনার নাম" autoComplete="name" />
        <label className="mt-3 block text-sm font-semibold">মোবাইল নম্বর</label>
        <input name="mobile" className="input" placeholder="01XXXXXXXXX" inputMode="tel" autoComplete="tel" />
        <label className="mt-3 block text-sm font-semibold">ইমেইল (এখানেই ইবুক যাবে)</label>
        <input name="email" type="email" className="input" placeholder="you@email.com" autoComplete="email" />

        <label className="mt-3 block text-sm font-semibold">পেমেন্ট মেথড</label>
        <div className="grid grid-cols-2 gap-2">
          {METHODS.filter((m) => m.manual || autoEnabled).map((m) => (
            <button type="button" key={m.id} onClick={() => setMethod(m.id)}
              className={`rounded-lg border-[1.5px] p-2.5 ${method === m.id ? "border-teal bg-teal/10 font-bold" : "border-line"}`}>
              {m.label}
            </button>
          ))}
        </div>

        {selected?.manual && (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-[15px]">
            <b>ম্যানুয়াল পেমেন্ট নির্দেশনা</b>
            <ol className="ml-5 list-decimal">
              <li>{selected.label} নম্বর <b>{manual[selected.id]}</b>-এ {amountLabel} Send Money করুন।</li>
              <li>নিচে Transaction ID লিখুন।</li>
              <li>যাচাইয়ের পর ইমেইলে ইবুক পাবেন।</li>
            </ol>
            <input name="trxId" className="input mt-2" placeholder="Transaction ID" />
          </div>
        )}

        <div className="my-4 flex justify-between rounded-xl bg-soft px-4 py-3 font-bold"><span>মোট</span><span>{amountLabel}</span></div>
        {msg && <p role="alert" className={`mb-3 text-sm ${msg.ok ? "text-teal" : "text-red-700"}`}>{msg.text}</p>}
        <button className="btn w-full disabled:opacity-60" disabled={busy}>{busy ? "অপেক্ষা করুন…" : "অর্ডার সাবমিট করুন"}</button>
        <button type="button" onClick={onClose} className="mt-3 block w-full text-center text-sm text-muted">বন্ধ করুন</button>
      </form>
    </div>
  );
}
