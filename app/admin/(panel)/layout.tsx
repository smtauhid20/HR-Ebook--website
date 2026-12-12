import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { logoutAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin", robots: { index: false, follow: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const s = await requireRole("support");
  const links = [
    ["/admin/dashboard", "ড্যাশবোর্ড"], ["/admin/orders", "অর্ডার"],
    ...(s.role !== "support" ? [["/admin/products", "পণ্য ও মূল্য"], ["/admin/content", "কনটেন্ট"], ["/admin/settings", "সেটিংস"]] : []),
  ];
  return (
    <div className="min-h-screen">
      <header className="bg-navy text-white"><div className="wrap flex flex-wrap items-center gap-x-5 gap-y-1 py-3">
        <b>📘 Admin</b>
        <nav className="flex flex-wrap gap-4 text-[15px]">{links.map(([h, t]) => <Link key={h} href={h} className="hover:underline">{t}</Link>)}</nav>
        <form action={logoutAction} className="ml-auto flex items-center gap-3 text-sm">
          <span className="opacity-80">{s.email} · {s.role}</span><button className="rounded bg-white/15 px-3 py-1">লগআউট</button>
        </form>
      </div></header>
      <div className="wrap py-8">{children}</div>
    </div>
  );
}
