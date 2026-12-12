import Link from "next/link";
import { db } from "@/lib/db";
import { taka, toBn } from "@/lib/pricing";

type Stats = { total_orders: number; successful: number; pending: number; rejected: number; total_customers: number;
  total_revenue: number; today_sales: number; month_sales: number; daily: { day: string; total: number }[] };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const { denied } = await searchParams;
  const { data } = await db().rpc("dashboard_stats");
  const st = data as Stats;
  const { data: recent } = await db().from("orders").select("id, order_no, amount, status, created_at, customers(full_name)").order("created_at", { ascending: false }).limit(8);
  const cards: [string, string][] = [
    ["মোট অর্ডার", toBn(st.total_orders)], ["মোট বিক্রি (সফল)", toBn(st.successful)], ["মোট আয়", taka(Number(st.total_revenue))],
    ["যাচাই বাকি", toBn(st.pending)], ["বাতিল", toBn(st.rejected)], ["মোট কাস্টমার", toBn(st.total_customers)],
    ["আজকের বিক্রি", taka(Number(st.today_sales))], ["এই মাসের বিক্রি", taka(Number(st.month_sales))],
  ];
  const max = Math.max(1, ...st.daily.map((d) => Number(d.total)));
  return (
    <div>
      {denied && <p className="mb-4 rounded bg-amber-50 p-3 text-sm">এই পেজে আপনার অনুমতি নেই।</p>}
      <h1 className="mb-5 text-2xl font-bold">ড্যাশবোর্ড</h1>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {cards.map(([l, v]) => <div key={l} className="card !p-4"><div className="text-sm text-muted">{l}</div><div className="text-2xl font-bold">{v}</div></div>)}
      </div>
      <div className="card mt-6">
        <h2 className="mb-3 font-bold">গত ৩০ দিনের বিক্রি (৳)</h2>
        <svg viewBox="0 0 600 140" className="w-full" role="img" aria-label="দৈনিক বিক্রির চার্ট">
          {st.daily.map((d, i) => { const h = (Number(d.total) / max) * 110; return (
            <g key={d.day}><rect x={i * 20 + 4} y={120 - h} width="14" height={h} rx="2" className="fill-teal"><title>{d.day}: {taka(Number(d.total))}</title></rect></g>); })}
          <line x1="0" y1="120" x2="600" y2="120" className="stroke-line" />
        </svg>
      </div>
      <div className="card mt-6 overflow-x-auto">
        <div className="mb-2 flex justify-between"><h2 className="font-bold">সাম্প্রতিক অর্ডার</h2><Link href="/admin/orders" className="text-sm text-brand underline">সব দেখুন</Link></div>
        <table className="w-full min-w-[480px] text-left text-sm"><tbody>
          {(recent ?? []).map((o) => (
            <tr key={o.id} className="border-t border-line"><td className="py-2"><Link className="text-brand underline" href={`/admin/orders/${o.id}`}>{o.order_no}</Link></td>
              <td>{(o.customers as unknown as { full_name: string })?.full_name}</td><td>{taka(Number(o.amount))}</td><td>{o.status}</td></tr>))}
        </tbody></table>
      </div>
    </div>
  );
}
