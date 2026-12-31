create table staff (id text primary key, name text not null,
  role text not null check (role in ('manager','cashier','waiter','kitchen')),
  pin_hash text not null, pin_salt text not null, active boolean not null default true);
create table zones (id text primary key, name_ckb text not null, name_en text not null, sort int not null);
create table dining_tables (id text primary key, zone_id text not null references zones,
  label text not null unique, seats int not null check (seats > 0), active boolean not null default true);
create table categories (id text primary key, name_ckb text not null, name_en text not null, sort int not null);
create table menu_items (id text primary key, category_id text not null references categories,
  name_ckb text not null, name_en text not null, price int not null check (price >= 0),
  station text not null check (station in ('kitchen','bar')), in_stock boolean not null default true, image text);
create table item_price_history (item_id text not null references menu_items, price int not null check (price >= 0),
  valid_from timestamptz not null default now(), primary key (item_id, valid_from));
create table modifiers (id text primary key, name_ckb text not null, name_en text not null,
  price int not null default 0 check (price >= 0));
create table shifts (id text primary key, opened_by text not null references staff,
  opened_at timestamptz not null, opening_cash int not null check (opening_cash >= 0),
  closed_at timestamptz, counted_cash int);
create unique index one_open_shift on shifts ((true)) where closed_at is null;
create table orders (id text primary key, table_id text references dining_tables,
  type text not null check (type in ('dine_in','takeaway')),
  status text not null default 'open' check (status in ('open','paid','merged','cancelled')),
  discount jsonb, tax_bp int not null default 0 check (tax_bp between 0 and 10000),
  opened_at timestamptz not null, opened_by text not null references staff,
  bill_requested_at timestamptz, closed_at timestamptz, version int not null default 1);
create unique index one_open_order_per_table on orders (table_id) where status = 'open';
create table order_items (id text primary key, order_id text not null references orders,
  item_id text not null references menu_items, name_ckb text not null, name_en text not null,
  unit_price int not null check (unit_price >= 0), qty int not null check (qty > 0),
  modifiers jsonb not null default '[]', note text, station text not null,
  sent_at timestamptz, ready_at timestamptz, voided_at timestamptz);
create table payments (id text primary key, order_id text not null references orders,
  shift_id text not null references shifts, method text not null check (method in ('cash','card')),
  amount int not null check (amount > 0), at timestamptz not null);
create table expenses (id text primary key,
  category text not null check (category in ('water','electricity','generator','rent','equipment','supplies')),
  amount int not null check (amount > 0), date date not null, from_drawer boolean not null default false,
  shift_id text references shifts, receipt text, note text, created_by text not null references staff,
  check (not from_drawer or shift_id is not null));
create table audit_log (id text primary key, at timestamptz not null default now(),
  staff_id text not null references staff, approved_by text references staff, action text not null,
  table_id text, order_id text, item_name text, reason text);
create table processed_ops (op_id text primary key, applied_at timestamptz not null default now());

create function deny_change() returns trigger language plpgsql as
$$ begin raise exception 'audit_log is append-only'; end $$;
create trigger audit_immutable before update or delete on audit_log
  for each row execute function deny_change();
