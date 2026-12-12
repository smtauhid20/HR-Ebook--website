-- =====================================================================
-- Ebook Store — PostgreSQL / Supabase schema (Step 1, v1)
-- Multi-ebook ready, idempotent payments, secure delivery.
-- Run in: Supabase Dashboard -> SQL Editor
-- All server access uses the service-role key (never exposed to browser).
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------- ENUMS ----------
create type order_status   as enum ('pending','processing','paid','completed','rejected','refunded');
create type payment_mode   as enum ('automatic','manual');
create type payment_state  as enum ('initiated','pending_verification','verified','failed','rejected','refunded');
create type admin_role     as enum ('owner','manager','support');
create type email_kind     as enum ('order_received','delivery','rejected','refund','resend');
create type email_state    as enum ('queued','sent','failed');

-- ---------- ADMIN USERS (RBAC) ----------
create table admin_users (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique,
  password_hash text not null,                 -- argon2id / bcrypt, never plain text
  full_name     text,
  role          admin_role not null default 'support',
  is_active     boolean not null default true,
  failed_logins int not null default 0,
  locked_until  timestamptz,
  last_login_at timestamptz,
  created_at    timestamptz not null default now()
);

-- ---------- PRODUCTS (ebooks) ----------
create table products (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique,
  title            text not null,
  subtitle         text,
  description      text,
  cover_path       text,                        -- public cover image (storage path)
  regular_price    numeric(12,2) not null check (regular_price >= 0),
  discount_enabled boolean not null default false,
  discount_percent numeric(5,2)  check (discount_percent between 0 and 100),
  offer_price      numeric(12,2) check (offer_price >= 0),
  offer_starts_at  timestamptz,
  offer_ends_at    timestamptz,
  currency         text not null default 'BDT',
  is_published     boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (offer_ends_at is null or offer_starts_at is null or offer_ends_at > offer_starts_at)
);

-- Price the customer pays right now (single source of truth for price logic)
create or replace function current_price(p products) returns numeric
language sql stable as $$
  select case
    when p.discount_enabled
     and (p.offer_starts_at is null or now() >= p.offer_starts_at)
     and (p.offer_ends_at   is null or now() <= p.offer_ends_at)
    then coalesce(p.offer_price,
                  round(p.regular_price * (1 - coalesce(p.discount_percent,0)/100.0), 2))
    else p.regular_price
  end
$$;

-- PDF files live in a PRIVATE storage bucket. Only the path is stored here.
create table product_files (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references products(id) on delete cascade,
  storage_path text not null,                   -- e.g. private-ebooks/hr-beginner-guide-v1.pdf
  file_name    text not null,
  size_bytes   bigint,
  sha256       text,
  version      int not null default 1,
  is_current   boolean not null default true,
  uploaded_at  timestamptz not null default now()
);
create unique index one_current_file_per_product on product_files(product_id) where is_current;

-- ---------- CUSTOMERS ----------
create table customers (
  id         uuid primary key default gen_random_uuid(),
  full_name  text not null,
  email      text not null,
  mobile     text not null,
  created_at timestamptz not null default now(),
  unique (email, mobile)
);
create index on customers (lower(email));

-- ---------- ORDERS ----------
create sequence order_seq start 1001;

create table orders (
  id             uuid primary key default gen_random_uuid(),
  order_no       text not null unique
                   default ('EB-' || to_char(now(),'YYMM') || '-' || nextval('order_seq')),
  customer_id    uuid not null references customers(id),
  product_id     uuid not null references products(id),
  -- price SNAPSHOT at order time: later price changes never alter old orders
  regular_price  numeric(12,2) not null,
  discount_amount numeric(12,2) not null default 0,
  amount         numeric(12,2) not null check (amount >= 0),
  currency       text not null default 'BDT',
  status         order_status not null default 'pending',
  payment_mode   payment_mode not null,
  delivered_at   timestamptz,                   -- set ONCE; guards against double delivery
  admin_note     text,
  reject_reason  text,
  ip_address     inet,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index on orders (status, created_at desc);
create index on orders (customer_id);

-- ---------- PAYMENTS ----------
create table payments (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid not null references orders(id) on delete cascade,
  method          text not null,                -- bkash | nagad | rocket | card | ...
  gateway         text,                         -- null for manual
  gateway_txn_id  text,                         -- gateway's transaction/payment id
  customer_trx_id text,                         -- manual: TrxID typed by customer
  sender_number   text,
  amount          numeric(12,2) not null,
  state           payment_state not null,
  verified_by     uuid references admin_users(id),
  verified_at     timestamptz,
  raw_response    jsonb,                        -- server-side verification payload
  created_at      timestamptz not null default now()
);
-- DUPLICATE TRANSACTION PROTECTION
create unique index uq_gateway_txn  on payments (gateway, gateway_txn_id)
  where gateway_txn_id is not null;
create unique index uq_manual_trxid on payments (method, customer_trx_id)
  where customer_trx_id is not null and state not in ('rejected','failed');
-- one successful payment per order
create unique index uq_one_verified_payment on payments (order_id) where state = 'verified';

-- Webhook/callback log. UNIQUE event id => replayed webhooks are ignored.
create table payment_events (
  id          uuid primary key default gen_random_uuid(),
  gateway     text not null,
  event_id    text not null,
  order_id    uuid references orders(id),
  payload     jsonb not null,
  signature_ok boolean,
  processed   boolean not null default false,
  received_at timestamptz not null default now(),
  unique (gateway, event_id)
);

-- ---------- SECURE DOWNLOADS ----------
create table download_tokens (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references orders(id) on delete cascade,
  token_hash  text not null unique,             -- store SHA-256 of token, not the token
  expires_at  timestamptz not null,
  max_downloads int not null default 5,
  download_count int not null default 0,
  revoked     boolean not null default false,
  created_at  timestamptz not null default now()
);

-- ---------- EMAIL LOG + RETRY QUEUE ----------
create table email_logs (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid references orders(id) on delete cascade,
  to_email    text not null,
  kind        email_kind not null,
  state       email_state not null default 'queued',
  attempts    int not null default 0,
  next_retry_at timestamptz default now(),
  last_error  text,
  provider_id text,
  created_at  timestamptz not null default now(),
  sent_at     timestamptz
);
create index on email_logs (state, next_retry_at);
-- at most ONE automatic delivery email per order
create unique index uq_one_delivery_email on email_logs(order_id)
  where kind = 'delivery' and state in ('queued','sent');

-- ---------- CMS: LANDING PAGE & SETTINGS ----------
create table landing_sections (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references products(id) on delete cascade,
  section_key text not null,   -- hero | problem | solution | benefits | inside | audience | why | author | offer | faq | cta
  content     jsonb not null,
  sort_order  int not null default 0,
  is_visible  boolean not null default true,
  unique (product_id, section_key)
);

-- Only REAL, consented reviews. Public page shows is_approved = true only.
create table testimonials (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid references products(id) on delete cascade,
  order_id    uuid references orders(id),       -- links review to a real purchase
  name        text not null,
  body        text not null,
  is_approved boolean not null default false,
  created_at  timestamptz not null default now()
);

create table site_settings (
  key         text primary key,   -- site_name, logo_path, favicon_path, whatsapp_number, whatsapp_welcome,
  value       jsonb not null,     -- contact_email, socials, manual_pay_numbers, seo, email_from ...
  is_secret   boolean not null default false,
  updated_at  timestamptz not null default now()
);
-- NOTE: gateway secrets/API keys live in ENV variables, not here.
-- This table keeps only non-secret config (numbers, labels, toggles).

-- ---------- AUDIT & ERROR LOG ----------
create table audit_logs (
  id         bigserial primary key,
  admin_id   uuid references admin_users(id),
  action     text not null,        -- order.approve, order.reject, price.update, ...
  entity     text, entity_id text,
  meta       jsonb,
  ip_address inet,
  created_at timestamptz not null default now()
);
create table error_logs (
  id bigserial primary key, scope text, message text, stack text, meta jsonb,
  created_at timestamptz not null default now()
);

-- ---------- RATE LIMIT (fallback if no Redis/Upstash) ----------
create table rate_limits (
  key text primary key, hits int not null default 0, window_start timestamptz not null default now()
);

-- ---------- updated_at trigger ----------
create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger t_products_upd before update on products for each row execute function touch_updated_at();
create trigger t_orders_upd   before update on orders   for each row execute function touch_updated_at();

-- ---------- ROW LEVEL SECURITY ----------
-- Deny-all for the anon/public key; server uses service-role (bypasses RLS).
alter table admin_users      enable row level security;
alter table customers        enable row level security;
alter table orders           enable row level security;
alter table payments         enable row level security;
alter table payment_events   enable row level security;
alter table download_tokens  enable row level security;
alter table email_logs       enable row level security;
alter table audit_logs       enable row level security;
alter table error_logs       enable row level security;
alter table rate_limits      enable row level security;
alter table product_files    enable row level security;
alter table site_settings    enable row level security;
-- Public read-only (landing page): published products, visible sections, approved reviews
alter table products         enable row level security;
alter table landing_sections enable row level security;
alter table testimonials     enable row level security;
create policy "public read published products" on products for select using (is_published);
create policy "public read visible sections"  on landing_sections for select using (is_visible);
create policy "public read approved reviews"  on testimonials for select using (is_approved);

-- ---------- SEED: first ebook (edit in admin panel later) ----------
insert into products (slug, title, subtitle, regular_price, discount_enabled, discount_percent, offer_price, is_published)
values ('hr-beginner-guide',
        'HR Beginner Guide',
        'শূন্য থেকে Human Resource Management — বাস্তব কর্মক্ষেত্রে HR শেখার সম্পূর্ণ প্র্যাক্টিক্যাল গাইড',
        500, true, 30, 350, false);
