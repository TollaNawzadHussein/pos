-- For the future Supabase/PostgreSQL backend. The local app does not use this yet.
create table restricted_payroll (id text primary key, venue_id text not null references venues,
  kind text not null check (kind in ('salary','advance','bonus','draw')), person text not null,
  amount int not null check (amount > 0), date date not null);
alter table restricted_payroll enable row level security;
alter table restricted_payroll force row level security;
create policy owner_only on restricted_payroll
  using (coalesce(nullif(current_setting('request.jwt.claims', true), '')::json->>'app_role','') = 'owner'
    and venue_id = nullif(current_setting('request.jwt.claims', true), '')::json->>'venue_id')
  with check (coalesce(nullif(current_setting('request.jwt.claims', true), '')::json->>'app_role','') = 'owner'
    and venue_id = nullif(current_setting('request.jwt.claims', true), '')::json->>'venue_id');
