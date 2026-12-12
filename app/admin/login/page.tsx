"use client";
import { useActionState } from "react";
import { loginAction } from "../actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState(loginAction, null);
  return (
    <main className="grid min-h-screen place-items-center bg-navy p-4">
      <form action={action} className="card w-full max-w-sm">
        <h1 className="mb-1 text-2xl font-bold">অ্যাডমিন লগইন</h1>
        <p className="mb-4 text-sm text-muted">শুধু অনুমোদিত ব্যবহারকারীর জন্য</p>
        <label className="text-sm font-semibold">ইমেইল</label>
        <input name="email" type="email" required autoComplete="username" className="input mb-3" />
        <label className="text-sm font-semibold">পাসওয়ার্ড</label>
        <input name="password" type="password" required autoComplete="current-password" className="input mb-4" />
        {state?.error && <p role="alert" className="mb-3 text-sm text-red-700">{state.error}</p>}
        <button className="btn w-full disabled:opacity-60" disabled={pending}>{pending ? "অপেক্ষা করুন…" : "লগইন"}</button>
      </form>
    </main>
  );
}
