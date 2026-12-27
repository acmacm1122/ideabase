-- Run after schema.sql. Safe to run again. Keeps all old payment rows.
create table if not exists plans (id text primary key, amount integer not null check (amount > 0), days integer not null check (days > 0));
insert into plans values ('pass30', 4500, 30) on conflict do nothing;
create table if not exists orders (id text primary key, user_id uuid references profiles on delete set null, amount integer not null, currency text not null default 'MMK', days integer not null,
  environment text not null check (environment in ('sandbox','production')), status text not null default 'PENDING' check (status in ('PENDING','PAID','FAILED','CANCELLED','EXPIRED','REFUNDED')),
  qr text, vendor text, vendor_qr_ref_id text, transaction_ref_id text, expires_at timestamptz not null, paid_at timestamptz, created_at timestamptz not null default now());
create unique index if not exists one_open_order on orders (user_id) where status = 'PENDING';
create table if not exists payment_events (id bigint generated always as identity primary key, order_id text not null, status text, result text not null, payload jsonb not null, received_at timestamptz not null default now());
alter table plans enable row level security; alter table orders enable row level security; alter table payment_events enable row level security;
drop policy if exists o_read on orders;
create policy o_read on orders for select using (user_id = auth.uid() or is_admin());
revoke all on plans, orders, payment_events from anon, authenticated;
grant select on orders to authenticated;
grant select on plans, profiles to service_role;
grant select, insert, update on orders, payment_events to service_role;

create or replace function apply_payment_event(p_order text, p_status text, p_amount numeric, p_currency text, p_txn text, p_qr_ref text, p_vendor text, p_payload jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare o orders; r text := 'ignored';
begin
  select * into o from orders where id = p_order for update; -- duplicate deliveries wait here
  if not found then r := 'unknown_order';
  elsif p_amount is distinct from o.amount or p_currency is distinct from o.currency then r := 'mismatch';
  elsif p_status = 'SUCCESS' then
    if o.status in ('PAID','REFUNDED') then r := 'duplicate';
    else
      update orders set status = 'PAID', paid_at = now(), transaction_ref_id = p_txn, vendor_qr_ref_id = coalesce(p_qr_ref, vendor_qr_ref_id), vendor = p_vendor where id = o.id;
      update profiles set pass_expires_at = greatest(pass_expires_at, now()) + make_interval(days => o.days) where id = o.user_id;
      r := 'activated';
    end if;
  elsif p_status = 'REFUNDED' then
    if o.status = 'REFUNDED' then r := 'duplicate';
    else
      if o.status = 'PAID' then update profiles set pass_expires_at = pass_expires_at - make_interval(days => o.days) where id = o.user_id; end if;
      update orders set status = 'REFUNDED' where id = o.id; r := 'refunded';
    end if;
  elsif p_status in ('FAILED','CANCELLED','EXPIRED') and o.status = 'PENDING' then
    update orders set status = p_status where id = o.id; r := 'closed';
  end if;
  insert into payment_events (order_id, status, result, payload) values (p_order, p_status, r, p_payload);
  return r;
end $$;
revoke all on function apply_payment_event(text,text,numeric,text,text,text,text,jsonb) from public, anon, authenticated;
grant execute on function apply_payment_event(text,text,numeric,text,text,text,text,jsonb) to service_role;

-- Close the old manual payment path (history stays).
revoke insert on payment_submissions from authenticated;
revoke execute on function approve_payment_submission(uuid), reject_payment_submission(uuid, text) from authenticated;
drop policy if exists shot_add on storage.objects;
