-- =====================================================================
-- 002_functions.sql — atomic business logic (run AFTER schema.sql)
-- Every money/delivery-critical step is one DB transaction with row locks,
-- so double payment / double delivery / race conditions cannot happen.
-- =====================================================================

-- Storage buckets (private for PDFs, public for covers/logos)
insert into storage.buckets (id, name, public) values ('ebooks','ebooks', false)
  on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('public-assets','public-assets', true)
  on conflict (id) do nothing;

-- ---------- rate limit (fixed window) ----------
create or replace function rate_limit_hit(p_key text, p_limit int, p_window_seconds int)
returns boolean language plpgsql security definer set search_path = public as $$
declare r rate_limits;
begin
  insert into rate_limits(key, hits, window_start) values (p_key, 1, now())
  on conflict (key) do update set
    hits = case when rate_limits.window_start < now() - make_interval(secs => p_window_seconds)
                then 1 else rate_limits.hits + 1 end,
    window_start = case when rate_limits.window_start < now() - make_interval(secs => p_window_seconds)
                then now() else rate_limits.window_start end
  returning * into r;
  return r.hits <= p_limit;      -- true = allowed
end $$;

-- ---------- create order (price is computed HERE, never trusted from browser) ----------
create or replace function create_order(
  p_slug text, p_name text, p_email text, p_mobile text,
  p_mode payment_mode, p_method text, p_trx text, p_ip inet)
returns table(o_id uuid, o_no text, o_amount numeric)
language plpgsql security definer set search_path = public as $$
declare prod products; cust uuid; price numeric; oid uuid; ono text;
begin
  select * into prod from products where slug = p_slug and is_published;
  if not found then raise exception 'PRODUCT_NOT_FOUND'; end if;
  price := current_price(prod);

  insert into customers(full_name, email, mobile)
  values (p_name, lower(p_email), p_mobile)
  on conflict (email, mobile) do update set full_name = excluded.full_name
  returning id into cust;

  insert into orders(customer_id, product_id, regular_price, discount_amount, amount,
                     currency, payment_mode, ip_address, status)
  values (cust, prod.id, prod.regular_price, prod.regular_price - price, price,
          prod.currency, p_mode, p_ip, 'pending')
  returning id, order_no into oid, ono;

  insert into payments(order_id, method, customer_trx_id, amount, state)
  values (oid, p_method, nullif(p_trx,''), price,
          case when p_mode = 'manual' then 'pending_verification' else 'initiated' end::payment_state);

  return query select oid, ono, price;
end $$;

-- ---------- automatic payment verified by SERVER (after gateway API check) ----------
create or replace function mark_order_paid(
  p_order uuid, p_gateway text, p_gateway_txn text, p_amount numeric, p_raw jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  select * into o from orders where id = p_order for update;
  if not found then return 'NOT_FOUND'; end if;
  if o.status in ('paid','completed') then return 'ALREADY'; end if;
  if o.status not in ('pending','processing') then return 'INVALID_STATE'; end if;
  if p_amount <> o.amount then return 'AMOUNT_MISMATCH'; end if;

  update payments set state = 'verified', gateway = p_gateway, gateway_txn_id = p_gateway_txn,
         raw_response = p_raw, verified_at = now()
   where order_id = p_order and state in ('initiated','pending_verification');
  if not found then return 'NO_PAYMENT_ROW'; end if;

  update orders set status = 'paid' where id = p_order;
  return 'OK';
exception when unique_violation then
  return 'DUPLICATE_TXN';
end $$;

-- ---------- manual payment: admin approve / reject ----------
create or replace function approve_manual_payment(p_order uuid, p_admin uuid)
returns text language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  select * into o from orders where id = p_order for update;
  if not found then return 'NOT_FOUND'; end if;
  if o.status in ('paid','completed') then return 'ALREADY'; end if;
  if o.status not in ('pending','processing') then return 'INVALID_STATE'; end if;
  if o.payment_mode <> 'manual' then return 'NOT_MANUAL'; end if;

  update payments set state = 'verified', verified_by = p_admin, verified_at = now()
   where order_id = p_order and state = 'pending_verification';
  if not found then return 'NO_PENDING_PAYMENT'; end if;

  update orders set status = 'paid' where id = p_order;
  insert into audit_logs(admin_id, action, entity, entity_id) values (p_admin,'order.approve','order',p_order::text);
  return 'OK';
end $$;

create or replace function reject_order(p_order uuid, p_admin uuid, p_reason text)
returns text language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  select * into o from orders where id = p_order for update;
  if not found then return 'NOT_FOUND'; end if;
  if o.status not in ('pending','processing') then return 'INVALID_STATE'; end if;
  update payments set state = 'rejected', verified_by = p_admin, verified_at = now()
   where order_id = p_order and state in ('pending_verification','initiated');
  update orders set status = 'rejected', reject_reason = p_reason where id = p_order;
  insert into audit_logs(admin_id, action, entity, entity_id, meta)
  values (p_admin,'order.reject','order',p_order::text, jsonb_build_object('reason',p_reason));
  return 'OK';
end $$;

create or replace function refund_order(p_order uuid, p_admin uuid)
returns text language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  select * into o from orders where id = p_order for update;
  if not found then return 'NOT_FOUND'; end if;
  if o.status not in ('paid','completed') then return 'INVALID_STATE'; end if;
  update orders set status = 'refunded' where id = p_order;
  update payments set state = 'refunded' where order_id = p_order and state = 'verified';
  update download_tokens set revoked = true where order_id = p_order;      -- cut access
  insert into audit_logs(admin_id, action, entity, entity_id) values (p_admin,'order.refund','order',p_order::text);
  return 'OK';
end $$;

-- ---------- delivery queue (at most ONE automatic delivery email per order) ----------
create or replace function queue_delivery(p_order uuid, p_kind email_kind)
returns uuid language plpgsql security definer set search_path = public as $$
declare o orders; c customers; eid uuid;
begin
  select * into o from orders where id = p_order for update;
  if not found or o.status not in ('paid','completed') then return null; end if;
  select * into c from customers where id = o.customer_id;

  if p_kind = 'delivery' then
    select id into eid from email_logs
     where order_id = p_order and kind = 'delivery' and state in ('queued','sent');
    if eid is not null then return eid; end if;          -- already queued/sent: do nothing
  end if;

  insert into email_logs(order_id, to_email, kind) values (p_order, c.email, p_kind) returning id into eid;
  return eid;
end $$;

-- Worker claims due emails (SKIP LOCKED => two workers never send the same mail)
create or replace function claim_due_emails(p_limit int default 10)
returns setof email_logs language plpgsql security definer set search_path = public as $$
begin
  return query
  with due as (
    select id from email_logs
     where state in ('queued','failed') and attempts < 5 and coalesce(next_retry_at, now()) <= now()
     order by created_at limit p_limit for update skip locked)
  update email_logs e set attempts = e.attempts + 1,
         next_retry_at = now() + make_interval(mins => (array[10,60,360,1440,1440])[least(e.attempts + 1, 5)])
    from due where e.id = due.id
  returning e.*;
end $$;

create or replace function mark_email_result(p_id uuid, p_ok boolean, p_provider text, p_error text)
returns void language plpgsql security definer set search_path = public as $$
declare e email_logs;
begin
  select * into e from email_logs where id = p_id for update;
  if not found then return; end if;
  if p_ok then
    update email_logs set state = 'sent', sent_at = now(), provider_id = p_provider, last_error = null where id = p_id;
    if e.kind in ('delivery','resend') then
      update orders set delivered_at = coalesce(delivered_at, now()),
             status = case when status = 'paid' then 'completed'::order_status else status end
       where id = e.order_id;
    end if;
  else
    update email_logs set state = 'failed', last_error = left(coalesce(p_error,''), 500) where id = p_id;
  end if;
end $$;

-- ---------- secure download ----------
create or replace function consume_download(p_hash text)
returns text language plpgsql security definer set search_path = public as $$
declare t download_tokens; o orders; path text;
begin
  select * into t from download_tokens where token_hash = p_hash for update;
  if not found or t.revoked or t.expires_at < now() or t.download_count >= t.max_downloads then return null; end if;
  select * into o from orders where id = t.order_id;
  if o.status not in ('paid','completed') then return null; end if;
  select storage_path into path from product_files where product_id = o.product_id and is_current;
  if path is null then return null; end if;
  update download_tokens set download_count = download_count + 1 where id = t.id;
  return path;
end $$;

-- ---------- dashboard ----------
create or replace function dashboard_stats()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'total_orders',      (select count(*) from orders),
    'successful',        (select count(*) from orders where status in ('paid','completed')),
    'pending',           (select count(*) from orders where status in ('pending','processing')),
    'rejected',          (select count(*) from orders where status = 'rejected'),
    'total_customers',   (select count(*) from customers),
    'total_revenue',     coalesce((select sum(amount) from orders where status in ('paid','completed')),0),
    'today_sales',       coalesce((select sum(amount) from orders where status in ('paid','completed')
                           and (created_at at time zone 'Asia/Dhaka')::date = (now() at time zone 'Asia/Dhaka')::date),0),
    'month_sales',       coalesce((select sum(amount) from orders where status in ('paid','completed')
                           and date_trunc('month', created_at at time zone 'Asia/Dhaka') = date_trunc('month', now() at time zone 'Asia/Dhaka')),0),
    'daily',             coalesce((select jsonb_agg(d order by d->>'day') from (
                           select jsonb_build_object('day', to_char(g.day,'YYYY-MM-DD'),
                             'total', coalesce(sum(o.amount),0)) d
                           from generate_series((now() at time zone 'Asia/Dhaka')::date - 29,
                                                (now() at time zone 'Asia/Dhaka')::date, interval '1 day') g(day)
                           left join orders o on o.status in ('paid','completed')
                             and (o.created_at at time zone 'Asia/Dhaka')::date = g.day::date
                           group by g.day) x), '[]'::jsonb)
  )
$$;

-- Lock the helper functions away from the public (anon) key: server-only.
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
grant  execute on all functions in schema public to service_role;

-- ---------- generic email helpers ----------
create or replace function queue_email(p_order uuid, p_kind email_kind)
returns uuid language plpgsql security definer set search_path = public as $$
declare c customers; o orders; eid uuid;
begin
  select * into o from orders where id = p_order;
  if not found then return null; end if;
  select * into c from customers where id = o.customer_id;
  insert into email_logs(order_id, to_email, kind) values (p_order, c.email, p_kind) returning id into eid;
  return eid;
end $$;

-- claim ONE specific email for immediate sending (same locking as the worker)
create or replace function claim_email(p_id uuid)
returns setof email_logs language plpgsql security definer set search_path = public as $$
begin
  return query
  update email_logs e set attempts = e.attempts + 1,
         next_retry_at = now() + make_interval(mins => (array[10,60,360,1440,1440])[least(e.attempts + 1, 5)])
   where e.id = p_id and e.state in ('queued','failed') and e.attempts < 5
  returning e.*;
end $$;

-- admin login lockout bookkeeping
create or replace function admin_login_failed(p_id uuid)
returns void language sql security definer set search_path = public as $$
  update admin_users set failed_logins = failed_logins + 1,
         locked_until = case when failed_logins + 1 >= 5 then now() + interval '15 minutes' else locked_until end
   where id = p_id;
$$;
create or replace function admin_login_ok(p_id uuid)
returns void language sql security definer set search_path = public as $$
  update admin_users set failed_logins = 0, locked_until = null, last_login_at = now() where id = p_id;
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
grant  execute on all functions in schema public to service_role;
