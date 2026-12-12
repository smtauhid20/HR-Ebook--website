# সেটআপ ও ডিপ্লয় — ধাপে ধাপে (কখন কী করবেন)

> ক্রম মানুন। প্রতিটি ধাপ শেষে নিজে পরীক্ষা করুন (`04-TEST-CHECKLIST.md`)।

## A. কম্পিউটারে (একবার) — Node.js ২২.৬ বা তার পরের সংস্করণ লাগবে (টেস্টের জন্য)
1. Node.js LTS ইন্সটল → ফোল্ডারে `npm install`
2. `npm test` → তিনটি suite-ই "all passed" দেখাতে হবে।
3. `cp .env.example .env.local` (Windows: ফাইল কপি করে নাম দিন)।

## B. Supabase (ডাটাবেস)
1. supabase.com → New project (পাসওয়ার্ড সংরক্ষণ করুন)।
2. **SQL Editor** → `db/schema.sql` পুরোটা পেস্ট করে Run।
3. তারপর `db/migrations/002_functions.sql` পুরোটা Run। (এরর এলে লাইনসহ আমাকে পাঠান।)
4. Project Settings → API থেকে `URL` ও `service_role` key নিয়ে `.env.local`-এ `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` বসান। **service_role key কাউকে দেবেন না, GitHub-এ তুলবেন না।**
5. Storage-এ `ebooks` (Private) ও `public-assets` (Public) বাকেট আছে কি না দেখুন (002 ফাইল বানায়; না থাকলে হাতে বানান)।

## C. অ্যাডমিন অ্যাকাউন্ট
1. `.env.local`-এ `SESSION_SECRET` দিন (৩২+ র‍্যান্ডম অক্ষর; `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)।
2. `npm run create-admin -- you@email.com "শক্তিশালী-পাসওয়ার্ড-১০+" owner "আপনার নাম"`
3. `npm run dev` → http://localhost:3000/admin/login

## D. ইমেইল (Resend)
1. resend.com অ্যাকাউন্ট → Domain যোগ ও DNS যাচাই (নিজের ডোমেইন থেকে পাঠাতে)।
2. API Key → `RESEND_API_KEY`; `EMAIL_FROM="HR Beginner Guide <orders@yourdomain.com>"`।

## E. প্রথম বিক্রয়-পরীক্ষা (Manual Payment)
1. Admin → পণ্য ও মূল্য → PDF আপলোড, কভার আপলোড, **"প্রকাশিত" টিক** দিয়ে সংরক্ষণ।
2. Admin → সেটিংস → আপনার bKash/Nagad/Rocket নম্বর, WhatsApp নম্বর।
3. সাইট থেকে নিজের দ্বিতীয় ইমেইল দিয়ে টেস্ট অর্ডার → Admin → অর্ডার → অনুমোদন → ইমেইলে ডাউনলোড লিঙ্ক → ডাউনলোড।

## F. Vercel-এ ডিপ্লয়
1. কোড GitHub-এ (প্রাইভেট রিপো) → vercel.com → Import।
2. Environment Variables-এ `.env.example`-এর সব কী বসান; `NEXT_PUBLIC_SITE_URL=https://আপনার-ডোমেইন`; `CRON_SECRET` দিন।
3. ⚠ `vercel.json`-এর cron প্রতি ১০ মিনিটে চলে; Vercel Hobby (ফ্রি) প্ল্যানে cron দিনে ১ বারের বেশি চলে না। বিকল্প: Pro প্ল্যান, বা বিনামূল্যে cron-job.org থেকে `GET https://আপনার-ডোমেইন/api/cron/email-retry` (Header: `Authorization: Bearer <CRON_SECRET>`) প্রতি ১০ মিনিটে কল করান। প্রথম ইমেইল ব্যর্থ হলেও Admin থেকে "পুনরায় ইমেইল করুন" দিয়ে পাঠানো যাবে।
4. ডোমেইন সংযোগ → HTTPS স্বয়ংক্রিয়।

## G. Automatic Payment (গেটওয়ে অনুমোদন পাওয়ার পর)
1. aamarPay (বা অন্য অনুমোদিত গেটওয়ে) থেকে Store ID ও Signature Key নিন।
2. `.env`: `PAYMENT_GATEWAY=aamarpay`, `AAMARPAY_STORE_ID`, `AAMARPAY_SIGNATURE_KEY`, শুরুতে `AAMARPAY_SANDBOX=true`।
3. Admin → সেটিংস → "কার্ড/অটোমেটিক পেমেন্ট চালু" টিক।
4. **Sandbox-এ পরীক্ষা:** সফল পেমেন্ট, ব্যর্থ পেমেন্ট, বাতিল — তিনটিই। সফল হলে অর্ডার `completed` ও ইমেইল আসতে হবে।
5. আমি যে ভেরিফিকেশন API (`trxcheck`) ব্যবহার করেছি তা aamarPay-এর ডকুমেন্ট অনুযায়ী লেখা, কিন্তু আসল ক্রেডেনশিয়াল ছাড়া এখানে চালানো যায়নি। Sandbox-এ রেসপন্সের ফিল্ডের নাম মিলিয়ে নিন (`lib/payments/verify.ts`); না মিললে রেসপন্সটি আমাকে পাঠান — ঠিক করে দেব।
6. তারপর `AAMARPAY_SANDBOX=false` ও লাইভ কী; নিজে ৳১০–৩৫০ দিয়ে আসল পেমেন্ট টেস্ট।

## H. নিয়মিত কাজ
- সাপ্তাহিক: `npm run backup` (ফোল্ডারটি নিরাপদ জায়গায় রাখুন; কাস্টমারের তথ্য আছে)। Supabase-এর নিজস্ব daily backup-ও চালু রাখুন।
- মূল PDF-এর কপি নিজের কাছে রাখুন।

---
## 🚦 লাইভ করার আগের গেট (মূল ডোমেইনে যাওয়ার আগে সব ✔ লাগবে)
1. `npm test` সব পাস · `npm run build` সফল (এরর এলে আমাকে পাঠান — Vercel-এ তুলবেন না)
2. Supabase-এ `schema.sql` ও `002_functions.sql` এরর ছাড়া রান হয়েছে
3. **নিরাপত্তা পরীক্ষা:** ব্রাউজার/Postman থেকে `https://<project>.supabase.co/rest/v1/rpc/approve_manual_payment` anon key দিয়ে কল করলে অবশ্যই *permission denied* আসতে হবে (ফাংশনগুলো শুধু সার্ভারের জন্য)। অনুমোদিত হয়ে গেলে লাইভ করবেন না — আমাকে জানান।
4. `04-TEST-CHECKLIST.md`-এর Manual-পেমেন্ট ও Admin অংশ সব ✔ (প্রথমে Vercel Preview URL-এ, তারপর মূল ডোমেইনে)
5. `content/site.json` বা Admin সেটিংসে আসল WhatsApp, কন্টাক্ট ইমেইল, bKash/Nagad/Rocket নম্বর — `example.com`/`XXXX` নেই
6. Refund সময়সীমা (`policies.json`) আপনার সিদ্ধান্ত অনুযায়ী লেখা
7. অটোমেটিক পেমেন্ট sandbox-এ পাস না করা পর্যন্ত সেটিংসে **বন্ধ** রাখুন; Manual দিয়েই লঞ্চ
8. লাইভের পর প্রথম আসল অর্ডার নিজে দিয়ে পুরো ফ্লো (পেমেন্ট → অনুমোদন → ইমেইল → ডাউনলোড) একবার যাচাই
9. `npm run backup` একবার চালিয়ে ব্যাকআপ নিন
