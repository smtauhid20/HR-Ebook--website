# Ebook Store — Website Architecture (ধাপ ১)

প্রোডাক্ট: **HR Beginner Guide** — লেখক SM Tauhidul Haq · প্রথম সংস্করণ, ডিসেম্বর ২০২৬
মূল্য: রেগুলার ৳500 → ৩০% ছাড় → অফার ৳350 (সাশ্রয় ৳150) — সব অ্যাডমিন প্যানেল থেকে পরিবর্তনযোগ্য।

---

## ১. টেক স্ট্যাক (কেন এটা)

| স্তর | পছন্দ | কারণ |
|---|---|---|
| Frontend + Backend | **Next.js (App Router) + TypeScript** | একই প্রজেক্টে পেজ + API, SEO ও দ্রুত লোডিং |
| Styling | Tailwind CSS + Hind Siliguri (বাংলা ফন্ট) | বাংলা টাইপোগ্রাফি ভালো, রেসপন্সিভ সহজ |
| Database | **Supabase (PostgreSQL)** | ফ্রি টিয়ার আছে, Private Storage ও ব্যাকআপ সুবিধা |
| File Storage | Supabase Storage — **Private bucket** | PDF কখনো পাবলিক URL-এ থাকবে না |
| Email | **Resend** (বা যেকোনো SMTP) | সহজ API, ডেলিভারি লগ |
| Payment (Auto) | বাংলাদেশি অ্যাগ্রিগেটর গেটওয়ে (নিচে দেখুন) | bKash/Nagad/Rocket/Card এক ইন্টিগ্রেশনে |
| Hosting | **Vercel** | Next.js-এর জন্য সবচেয়ে সহজ, ফ্রি/সস্তা শুরু |
| Rate limit | Upstash Redis (বা `rate_limits` টেবিল) | brute-force ও spam ঠেকানো |

## ২. পেমেন্ট গেটওয়ে — বাস্তব পরামর্শ

- bKash/Nagad-এর **সরাসরি মার্চেন্ট API** পেতে সাধারণত ট্রেড লাইসেন্স/ব্যবসায়িক কাগজপত্র ও অনুমোদন লাগে — সময় লাগে।
- দ্রুত শুরু করতে **অ্যাগ্রিগেটর গেটওয়ে** (যেমন SSLCommerz, aamarPay, ShurjoPay) সাধারণত বেশি সহজ — তারা এক ইন্টিগ্রেশনে bKash, Nagad, Rocket ও কার্ড দেয়। *(শর্ত, ফি ও অনুমোদন প্রক্রিয়া বদলায় — ইন্টিগ্রেশনের আগে তাদের অফিশিয়াল সাইটে যাচাই করা হবে।)*
- **সুপারিশ:** প্রথমে **Manual Payment** দিয়ে লঞ্চ করুন (কোনো অনুমোদন ছাড়াই চলে), সমান্তরালে একটি অ্যাগ্রিগেটরে আবেদন করুন। অনুমোদন এলে Automatic চালু।
- কোড **Payment Provider Adapter** প্যাটার্নে লেখা হবে: নতুন গেটওয়ে = একটি নতুন ফাইল, বাকি সিস্টেম অপরিবর্তিত।

> গুরুত্বপূর্ণ: গেটওয়ের সত্যিকারের API Key/Secret ছাড়া Automatic Payment আমি **পরীক্ষা করে "কাজ করছে" বলতে পারব না**। কী পরীক্ষা হয়েছে আর কী বাকি — প্রতিটি ধাপের শেষে স্পষ্ট লিখব।

## ৩. ফোল্ডার স্ট্রাকচার

```
ebook-store/
├─ app/
│  ├─ (public)/
│  │  ├─ page.tsx                 # Landing page
│  │  ├─ checkout/[slug]/page.tsx # Order form
│  │  ├─ order/[orderNo]/page.tsx # Status / thank-you
│  │  └─ download/[token]/route.ts# Secure download
│  ├─ admin/
│  │  ├─ login/  dashboard/  orders/  products/  content/  settings/
│  └─ api/
│     ├─ orders/route.ts
│     ├─ pay/[gateway]/init|callback|webhook/route.ts
│     ├─ admin/**                  # সব রুট session + role চেক করে
│     └─ cron/email-retry/route.ts # Vercel Cron
├─ lib/
│  ├─ db.ts  auth.ts  rbac.ts  csrf.ts  ratelimit.ts  logger.ts
│  ├─ pricing.ts                   # current price logic
│  ├─ orders.ts                    # state machine + idempotent fulfil()
│  ├─ payments/{index,manual,aamarpay,sslcommerz,...}.ts   # Adapters
│  ├─ email/{send,templates}.ts
│  └─ storage.ts                   # signed URL generation
├─ db/schema.sql  db/migrations/
├─ docs/
└─ .env.example                    # সব secret এখানে (কোডে নয়)
```

## ৪. মূল ফ্লো

### Customer
```
Landing → Order Now → Form (নাম, মোবাইল, ইমেইল, পেমেন্ট মেথড)
   ├─ Automatic → Order(pending) → Gateway redirect → Pay
   │      → Webhook/Callback → SERVER verifies with gateway API
   │      → amount + order match? → payment=verified, order=paid → fulfil()
   └─ Manual → bKash/Nagad/Rocket-এ Send Money → TrxID submit
          → Order(pending) / payment=pending_verification → Admin approve → fulfil()
```

### `fulfil(orderId)` — একমাত্র ডেলিভারি ফাংশন (idempotent)
1. একটি DB transaction-এ `orders` রো লক (`SELECT … FOR UPDATE`)।
2. `delivered_at IS NOT NULL` হলে → কিছুই না করে ফেরত (ডাবল ডেলিভারি অসম্ভব)।
3. `download_tokens` তৈরি (র‍্যান্ডম টোকেন; DB-তে শুধু hash; মেয়াদ ও সর্বোচ্চ ডাউনলোড সংখ্যা)।
4. `email_logs` কিউতে `delivery` ইমেইল (unique index দ্বিতীয়টি আটকায়)।
5. ইমেইল পাঠানো → সফল হলে `delivered_at` সেট, order=`completed`; ব্যর্থ হলে retry (১০ মি → ১ ঘণ্টা → ৬ ঘণ্টা → ২৪ ঘণ্টা)।
6. অ্যাডমিন চাইলে "Resend" — নতুন টোকেন, পুরনো revoke।

### Order Status Machine
`pending → processing → paid → completed` · `pending/processing → rejected` · `paid/completed → refunded`
(অবৈধ লাফ — যেমন rejected → completed — কোড ব্লক করবে।)

## ৫. সিকিউরিটি চেকলিস্ট ও বাস্তবায়ন

| প্রয়োজন | কীভাবে |
|---|---|
| Admin login | Email + password, **argon2id/bcrypt**, ৫ ভুলে অস্থায়ী লক, httpOnly+Secure+SameSite cookie session |
| RBAC | `owner` (সব) · `manager` (অর্ডার/কনটেন্ট) · `support` (অর্ডার দেখা/ইমেইল রিসেন্ড) |
| CSRF | SameSite=Strict cookie + state-changing রুটে CSRF token/Origin চেক |
| XSS | React escaping; কাস্টম HTML কনটেন্ট sanitize; CSP header |
| SQL Injection | সব কোয়েরি parameterized (Supabase client/prepared) |
| Rate limiting | login, order create, TrxID submit, download — IP+ইমেইল ভিত্তিক |
| Payment verification | Success URL **কখনো বিশ্বাস নয়**; গেটওয়ের Validation API দিয়ে server-side যাচাই + amount/currency/order মিলানো + webhook signature |
| Duplicate protection | `payments` ও `payment_events`-এ unique index (schema.sql দেখুন) |
| Protected download | Private bucket + টোকেন + মেয়াদ + সীমা → short-lived signed URL (১–২ মিনিট) |
| Backup | Supabase daily backup + সাপ্তাহিক `pg_dump` স্ক্রিপ্ট + কোড Git-এ |
| Logging | `audit_logs` (অ্যাডমিন অ্যাকশন), `error_logs` (সার্ভার এরর) |
| Secrets | শুধু ENV; `.env.example` কমিট হবে, `.env` নয় |

## ৬. কনটেন্ট নীতি (আপনার নির্দেশ অনুযায়ী)

- **ভুয়া টেস্টিমোনিয়াল নয়।** Testimonials সেকশন `testimonials` টেবিল থেকে শুধু `is_approved = true` রিভিউ দেখায়; কিনেছেন এমন ক্রেতার রিভিউ অর্ডারের সাথে লিঙ্কড। রিভিউ না থাকলে সেকশন লুকানো থাকে।
- "চাকরি পাবেন/বেতন বাড়বে" ধরনের ফলাফলের প্রতিশ্রুতি নয়। দাবি শুধু বইয়ের আসল বিষয়বস্তু নিয়ে (Recruitment, Payroll, শ্রম আইন, PMS, Employee Relations, ২৫+ ফর্ম/টেমপ্লেট)।
- বইয়ের ডিসক্লেইমার (আইনি পরামর্শের বিকল্প নয়; bdlaws.minlaw.gov.bd থেকে যাচাই) ল্যান্ডিং পেজেও থাকবে।
- বইয়ের কপিরাইট নোট অনুযায়ী ফর্ম/টেমপ্লেট ক্রেতা নিজের কাজে ব্যবহার করতে পারবেন, বইসহ পুনর্বিক্রয় নয় — চেকআউট পেজে সংক্ষেপে উল্লেখ থাকবে।

## ৭. ধাপভিত্তিক রোডম্যাপ — কখন কী করবেন

| ধাপ | আমি করব | **আপনাকে করতে হবে (কখন)** | ব্যাকআপ |
|---|---|---|---|
| **১ ✅** | Architecture, DB schema, UI preview | UI preview দেখে মতামত দিন; এই সপ্তাহে ডোমেইন নাম ঠিক করুন | `step1-backup.zip` |
| **২** | Next.js প্রজেক্ট সেটআপ, Landing Page (বাংলা), Pricing logic, SEO | GitHub অ্যাকাউন্ট খুলুন। ইবুকের কভার ইমেজ (PNG/JPG) ও লেখকের ছবি প্রস্তুত রাখুন | `step2-backup.zip` |
| **৩** | Supabase সংযোগ, Order Form, Order ID, DB-তে সংরক্ষণ | **Supabase** অ্যাকাউন্ট খুলে প্রজেক্ট বানান → `schema.sql` রান করুন (আমি গাইড দেব) → URL/Key আমাকে নয়, `.env`-এ বসান | `step3-backup.zip` |
| **৪** | Admin Login, RBAC, Dashboard, Order Management, Manual Payment approve/reject | নিজের bKash/Nagad/Rocket পার্সোনাল/মার্চেন্ট নম্বর ঠিক করুন | `step4-backup.zip` |
| **৫** | Secure PDF storage, download token, Email (Resend) + retry + resend | **Resend** অ্যাকাউন্ট ও ডোমেইন ভেরিফাই; ফাইনাল PDF প্রস্তুত | `step5-backup.zip` |
| **৬** | Product/Pricing/Content/Settings admin, WhatsApp বাটন | WhatsApp নম্বর ও ওয়েলকাম মেসেজ ঠিক করুন | `step6-backup.zip` |
| **৭** | Gateway Adapter (Automatic) + webhook verification | **এখনই (ধাপ ২-এর সময়) গেটওয়েতে আবেদন করুন** — অনুমোদনে দিন লাগে। Sandbox Key পেলে `.env`-এ দিন | `step7-backup.zip` |
| **৮** | Security hardening, টেস্ট, Vercel ডিপ্লয় গাইড | Vercel অ্যাকাউন্ট, ডোমেইন সংযোগ; ১–২টি আসল ৳১০ টেস্ট পেমেন্ট | `final-backup.zip` |

**লঞ্চের আগে আইনি/ব্যবসায়িক:** ট্রেড লাইসেন্স/ট্যাক্স সংক্রান্ত প্রয়োজন আপনার অবস্থা অনুযায়ী যাচাই করুন; Privacy Policy, Refund Policy ও Terms পেজ থাকবে (ধাপ ২-এ খসড়া দেব)।

## ৮. এই পরিবেশের সীমাবদ্ধতা (স্বচ্ছতা)

এই সেশনে ইন্টারনেট থেকে প্যাকেজ ইন্সটল (`npm install`) বন্ধ। তাই এখানে Next.js প্রজেক্ট বিল্ড ও রান করে **পরীক্ষা করা যাবে না**। ধাপ ১-এর ফাইল (ডকুমেন্ট, SQL, HTML প্রিভিউ) এই কারণে প্রভাবিত নয়। ধাপ ২ থেকে কোড লিখলে সেটি **"লেখা হয়েছে, কিন্তু এখানে চালিয়ে পরীক্ষা হয়নি"** হিসেবে চিহ্নিত থাকবে, এবং আপনার কম্পিউটারে `npm install && npm run dev` চালিয়ে পরীক্ষার ধাপ দেওয়া হবে। নেটওয়ার্ক সেটিংসে প্যাকেজ ইন্সটল চালু করে নতুন চ্যাটে এলে আমি এখানেই বিল্ড ও টেস্ট করতে পারব।
