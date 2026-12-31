create table venues (id text primary key, name text not null);
insert into venues values ('main', 'Main');
do $$ declare t text; begin
  foreach t in array array['staff','zones','dining_tables','categories','menu_items','item_price_history','modifiers','shifts',
    'orders','order_items','payments','expenses','audit_log','processed_ops'] loop
    execute format('alter table %I add column venue_id text not null default ''main'' references venues', t);
  end loop;
end $$;
alter table dining_tables drop constraint dining_tables_label_key, add column active_label text generated always as (case when active then label end) stored;
alter table dining_tables add unique (venue_id, active_label);
drop index one_open_shift;
create unique index one_open_shift on shifts (venue_id) where closed_at is null;
-- still required before multi-tenant use: composite (venue_id, id) foreign keys and row level security
