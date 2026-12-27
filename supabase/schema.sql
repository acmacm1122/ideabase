-- IDEABASE database setup. Safe to run again, on a new or existing project.
-- It does not delete any rows.
create table if not exists profiles (id uuid primary key references auth.users on delete cascade, email text not null, is_admin boolean not null default false, pass_expires_at timestamptz, created_at timestamptz not null default now());
create table if not exists ideas (id uuid primary key default gen_random_uuid(), slug text unique not null, title text not null, summary text not null, capital_range text not null, est_profit text not null, time_needed text not null, level_label text not null, location_note text not null, tags text[] not null default '{}', body_json jsonb not null default '{}', is_sample boolean not null default false, created_at timestamptz not null default now());
alter table ideas add column if not exists category text not null default 'General';
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'ideas' and column_name = 'cover_url')
  and not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'ideas' and column_name = 'cover_image_url')
  then alter table ideas rename column cover_url to cover_image_url; end if;
end $$;
alter table ideas add column if not exists cover_image_url text;
alter table ideas add column if not exists status text not null default 'published' check (status in ('draft','published'));
create table if not exists payment_submissions (id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles on delete cascade, method text not null check (method in ('kbzpay','wavepay','ayapay')), txn_ref text not null, screenshot_path text not null, status text not null default 'pending' check (status in ('pending','approved','rejected')), admin_note text, created_at timestamptz not null default now());
create unique index if not exists one_pending on payment_submissions (user_id) where status = 'pending';
create unique index if not exists one_txn on payment_submissions (method, txn_ref) where status <> 'rejected';

create or replace function new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin insert into profiles (id, email) values (new.id, new.email) on conflict do nothing; return new; end $$;
drop trigger if exists on_signup on auth.users;
create trigger on_signup after insert on auth.users for each row execute function new_user();
insert into profiles (id, email) select id, email from auth.users on conflict do nothing;

create or replace function is_admin() returns boolean language sql stable security definer set search_path = public as $$
select exists (select 1 from profiles where id = auth.uid() and is_admin) $$;
create or replace function has_pass() returns boolean language sql stable security definer set search_path = public as $$
select exists (select 1 from profiles where id = auth.uid() and (is_admin or pass_expires_at > now())) $$;

alter table profiles enable row level security;
alter table ideas enable row level security;
alter table payment_submissions enable row level security;
drop policy if exists p_read on profiles;
create policy p_read on profiles for select using (id = auth.uid() or is_admin());
drop policy if exists i_read on ideas;
create policy i_read on ideas for select using (is_admin() or (status = 'published' and has_pass()));
drop policy if exists i_add on ideas;
create policy i_add on ideas for insert with check (is_admin());
drop policy if exists i_edit on ideas;
create policy i_edit on ideas for update using (is_admin()) with check (is_admin());
drop policy if exists s_read on payment_submissions;
create policy s_read on payment_submissions for select using (user_id = auth.uid() or is_admin());
drop policy if exists s_add on payment_submissions;
create policy s_add on payment_submissions for insert with check (user_id = auth.uid() and status = 'pending' and admin_note is null and screenshot_path like auth.uid()::text || '/%');

create or replace function approve_payment_submission(sub_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  if not is_admin() then raise exception 'not allowed'; end if;
  update payment_submissions set status = 'approved' where id = sub_id and status = 'pending' returning user_id into uid;
  if uid is null then raise exception 'already reviewed'; end if;
  update profiles set pass_expires_at = greatest(pass_expires_at, now()) + interval '30 days' where id = uid;
end $$;
create or replace function reject_payment_submission(sub_id uuid, note text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'not allowed'; end if;
  update payment_submissions set status = 'rejected', admin_note = note where id = sub_id and status = 'pending';
  if not found then raise exception 'already reviewed'; end if;
end $$;

revoke all on profiles, ideas, payment_submissions from anon;
revoke all on function new_user() from public, anon, authenticated;
revoke execute on function approve_payment_submission(uuid), reject_payment_submission(uuid, text) from public, anon;
grant select on profiles to authenticated;
grant select, insert on ideas, payment_submissions to authenticated;
grant update on ideas to authenticated;
grant execute on function is_admin(), has_pass() to anon, authenticated;
grant execute on function approve_payment_submission(uuid), reject_payment_submission(uuid, text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('payment-screenshots','payment-screenshots',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png','image/webp'];
drop policy if exists shot_add on storage.objects;
create policy shot_add on storage.objects for insert to authenticated with check (bucket_id = 'payment-screenshots' and (storage.foldername(name))[1] = auth.uid()::text and lower(storage.extension(name)) in ('jpg','jpeg','png','webp'));
drop policy if exists shot_read on storage.objects;
create policy shot_read on storage.objects for select to authenticated using (bucket_id = 'payment-screenshots' and public.is_admin());
