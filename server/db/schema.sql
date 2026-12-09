-- Nearby Shops database schema (PostgreSQL 13+). Safe to run repeatedly.

do $$ begin
  create type unit as enum ('kg', 'g', 'l', 'ml', 'pc', 'dozen', 'pack');
exception when duplicate_object then null; end $$;

do $$ begin
  create type shop_category as enum (
    'grocery', 'vegetables', 'fruits', 'fish', 'meat', 'dairy',
    'tea', 'bakery', 'sweets', 'pharmacy', 'general'
  );
exception when duplicate_object then null; end $$;

create or replace function touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------- owners (login accounts)
create table if not exists owners (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique check (email = lower(email) and email like '%_@_%'),
  password_hash text not null,
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------- catalogue
create table if not exists catalog_items (
  key              text primary key,
  category         shop_category not null,
  names            jsonb not null check (jsonb_typeof(names) = 'object'),
  aliases          text[] not null default '{}',
  unit             unit not null,
  unit_qty         numeric(10, 3) not null check (unit_qty > 0),
  default_price    numeric(10, 2) not null check (default_price >= 0),
  shelf_days       integer check (shelf_days >= 0),
  image_path       text,          -- e.g. catalog/rohu.jpg (served by the API)
  image_credit     text,
  image_source_url text,
  updated_at       timestamptz not null default now()
);

drop trigger if exists catalog_items_touch on catalog_items;
create trigger catalog_items_touch before update on catalog_items
  for each row execute function touch_updated_at();

-- ---------------------------------------------------------------- shops (one per owner)
create table if not exists shops (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null unique references owners (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 2 and 80),
  category    shop_category not null,
  owner_name  text not null check (char_length(btrim(owner_name)) between 1 and 80),
  mobile      text not null check (mobile ~ '^[0-9]{10}$'),
  address     text not null default '',
  latitude    double precision not null check (latitude between -90 and 90),
  longitude   double precision not null check (longitude between -180 and 180),
  is_open     boolean not null default true,
  photo_path  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists shops_lat_lng_idx on shops (latitude, longitude);

drop trigger if exists shops_touch on shops;
create trigger shops_touch before update on shops
  for each row execute function touch_updated_at();

-- ---------------------------------------------------------------- products
create table if not exists products (
  id           uuid primary key default gen_random_uuid(),
  shop_id      uuid not null references shops (id) on delete cascade,
  names        jsonb not null check (jsonb_typeof(names) = 'object' and names <> '{}'::jsonb),
  primary_lang text not null default 'en',
  catalog_key  text references catalog_items (key) on delete set null,
  price        numeric(10, 2) not null check (price > 0),
  unit_qty     numeric(10, 3) not null check (unit_qty > 0),
  unit         unit not null,
  expiry       date,
  in_stock     boolean not null default true,
  image_path   text,           -- uploads/<owner>/<file>.jpg or catalog/<key>.jpg
  search_text  text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists products_shop_idx on products (shop_id);

-- Lower-cased names in every language + catalogue aliases, for multilingual search.
create or replace function products_set_search_text()
returns trigger language plpgsql as $$
declare
  extra text := '';
begin
  if new.catalog_key is not null then
    select coalesce((select string_agg(v, ' ') from jsonb_each_text(c.names) as n(k, v)), '')
           || ' ' || coalesce(array_to_string(c.aliases, ' '), '')
      into extra
      from catalog_items c
     where c.key = new.catalog_key;
  end if;
  new.search_text := lower(
    coalesce((select string_agg(v, ' ') from jsonb_each_text(new.names) as n(k, v)), '') || ' ' || coalesce(extra, '')
  );
  return new;
end $$;

drop trigger if exists products_search on products;
create trigger products_search before insert or update of names, catalog_key on products
  for each row execute function products_set_search_text();

drop trigger if exists products_touch on products;
create trigger products_touch before update on products
  for each row execute function touch_updated_at();

-- ---------------------------------------------------------------- customers
create table if not exists customers (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 80),
  mobile     text not null check (mobile ~ '^[0-9]{10}$'),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- pickup orders
do $$ begin
  create type order_status as enum ('pending', 'accepted', 'ready', 'completed', 'rejected', 'cancelled');
exception when duplicate_object then null; end $$;

create table if not exists orders (
  id              uuid primary key default gen_random_uuid(),
  code            text not null check (code ~ '^[0-9]{4}$'),
  shop_id         uuid not null references shops (id) on delete cascade,
  customer_id     uuid not null references customers (id) on delete cascade,
  customer_name   text not null,
  customer_mobile text not null,
  -- Snapshot of what was ordered, priced by the server at order time.
  items           jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) > 0),
  total           numeric(12, 2) not null check (total >= 0),
  note            text check (char_length(note) <= 300),
  status          order_status not null default 'pending',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists orders_shop_idx on orders (shop_id, created_at desc);
create index if not exists orders_customer_idx on orders (customer_id, created_at desc);

drop trigger if exists orders_touch on orders;
create trigger orders_touch before update on orders
  for each row execute function touch_updated_at();

-- ================================================================ v3: accounts, devices, admin, ratings

-- Customers register with mobile + password (older rows from quick sign-in have no password).
alter table customers add column if not exists password_hash text;
alter table customers add column if not exists email text;
alter table customers add column if not exists is_blocked boolean not null default false;
create unique index if not exists customers_mobile_registered on customers (mobile) where password_hash is not null;

alter table owners add column if not exists is_blocked boolean not null default false;

-- Platform administrators (created with `npm run admin:create`; never visible in the app).
create table if not exists admins (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique check (email = lower(email)),
  name          text not null default 'Admin',
  password_hash text not null,
  created_at    timestamptz not null default now()
);

-- One row per signed-in device. Tokens carry the session id, so logging out (or an admin)
-- can revoke a single phone.
create table if not exists sessions (
  id           uuid primary key default gen_random_uuid(),
  role         text not null check (role in ('owner', 'customer', 'admin')),
  user_id      uuid not null,
  device_id    text,
  device_name  text,
  platform     text,
  os_version   text,
  app_version  text,
  ip           text,
  user_agent   text,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at   timestamptz
);
create index if not exists sessions_user_idx on sessions (role, user_id);

-- When each pickup step happened.
alter table orders add column if not exists accepted_at  timestamptz;
alter table orders add column if not exists ready_at     timestamptz;
alter table orders add column if not exists completed_at timestamptz;
alter table orders add column if not exists closed_at    timestamptz; -- rejected / cancelled

-- Two-way ratings after a completed pickup.
do $$ begin
  create type rating_direction as enum ('customer_to_shop', 'shop_to_customer');
exception when duplicate_object then null; end $$;

create table if not exists ratings (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references orders (id) on delete cascade,
  direction   rating_direction not null,
  shop_id     uuid not null references shops (id) on delete cascade,
  customer_id uuid not null references customers (id) on delete cascade,
  stars       smallint not null check (stars between 1 and 5),
  comment     text check (char_length(comment) <= 300),
  created_at  timestamptz not null default now(),
  unique (order_id, direction)
);
create index if not exists ratings_shop_idx on ratings (shop_id) where direction = 'customer_to_shop';
create index if not exists ratings_customer_idx on ratings (customer_id) where direction = 'shop_to_customer';

-- ================================================================ v4: photos stored in the database
-- (hosts like Render's free plan wipe the disk on every restart, so uploads live here)
create table if not exists images (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references owners (id) on delete cascade,
  kind       text not null default 'product' check (kind in ('product', 'shop')),
  mime       text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  bytes      bytea not null,
  size       integer not null check (size <= 5242880),
  created_at timestamptz not null default now()
);
create index if not exists images_owner_idx on images (owner_id);

-- ================================================================ v5: crash reports, photo credits
alter table images add column if not exists credit text;

-- Crashes and errors sent by the apps (shown to the admin) so problems on phones can be fixed.
create table if not exists client_errors (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('js', 'native', 'render')),
  message     text not null,
  stack       text,
  platform    text,
  device_name text,
  os_version  text,
  app_version text,
  ip          text,
  created_at  timestamptz not null default now()
);
create index if not exists client_errors_time_idx on client_errors (created_at desc);

-- ================================================================ v4: admin team & password reset

-- 'owner' = super admin (everything; the only one who gives access), 'admin' = full use of the console,
-- 'viewer' = teammate who can see everything but change nothing,
-- 'pending' = registered on the admin sign-in, waiting for a super admin to give access.
alter table admins add column if not exists role text not null default 'owner';
alter table admins drop constraint if exists admins_role_check;
alter table admins add constraint admins_role_check check (role in ('owner', 'admin', 'viewer', 'pending'));
alter table admins add column if not exists invited_by uuid references admins (id) on delete set null;
alter table admins add column if not exists last_login_at timestamptz;
-- One-time 6-digit code to set a password: an invite (new teammate) or a reset (forgot password).
-- Short-lived and shown to full admins on the Team page so they can pass it on.
alter table admins add column if not exists setup_code text;
alter table admins add column if not exists setup_kind text check (setup_kind in ('invite', 'reset'));
alter table admins add column if not exists setup_expires_at timestamptz;

-- ================================================================ v6: product offers

-- {type:'percent',percent} | {type:'bogo',buy,get} | {type:'qty_off',min_qty,amount}, optional ends (date).
-- Validated by the API (server/src/offers.js); applied to order prices by the server.
alter table products add column if not exists offer jsonb check (offer is null or jsonb_typeof(offer) = 'object');

-- ================================================================ v7: owner and customer photos

-- Shop owner's own photo (shown to customers next to the shop photo).
alter table shops add column if not exists owner_photo_path text;
-- Customer's profile photo (shown to the shop on their orders).
alter table customers add column if not exists photo_path text;
-- Photos can now belong to a customer instead of an owner.
alter table images alter column owner_id drop not null;
alter table images add column if not exists customer_id uuid references customers (id) on delete cascade;
create index if not exists images_customer_idx on images (customer_id);
alter table images drop constraint if exists images_kind_check;
alter table images add constraint images_kind_check check (kind in ('product', 'shop', 'owner', 'customer'));
alter table images drop constraint if exists images_has_uploader;
alter table images add constraint images_has_uploader check (owner_id is not null or customer_id is not null);

-- ================================================================ v8: home delivery, online payment, live tracking

-- Delivery settings: fee = max(minimum, per-km rate × distance), only within max_km.
alter table shops add column if not exists delivery_enabled boolean not null default false;
alter table shops add column if not exists delivery_per_km numeric(8, 2) not null default 10 check (delivery_per_km >= 0);
alter table shops add column if not exists delivery_min_fee numeric(8, 2) not null default 10 check (delivery_min_fee >= 0);
alter table shops add column if not exists delivery_max_km numeric(6, 2) not null default 3 check (delivery_max_km > 0);
-- The shop's UPI ID: customers pay straight into the owner's account from PhonePe / Google Pay / any UPI app.
alter table shops add column if not exists upi_id text;
alter table shops add column if not exists upi_name text;

alter table orders add column if not exists fulfilment text not null default 'pickup';
alter table orders drop constraint if exists orders_fulfilment_check;
alter table orders add constraint orders_fulfilment_check check (fulfilment in ('pickup', 'delivery'));
alter table orders add column if not exists items_total numeric(12, 2);
alter table orders add column if not exists delivery_fee numeric(10, 2) not null default 0;
alter table orders add column if not exists delivery_km numeric(6, 2);
alter table orders add column if not exists delivery_address text;
alter table orders add column if not exists delivery_latitude double precision;
alter table orders add column if not exists delivery_longitude double precision;
-- cash = pay at the shop; upi / card = online. Delivery orders are always online.
alter table orders add column if not exists payment_method text not null default 'cash';
alter table orders drop constraint if exists orders_payment_method_check;
alter table orders add constraint orders_payment_method_check check (payment_method in ('cash', 'online', 'upi', 'card'));
-- unpaid → claimed (customer says UPI done; shop checks its bank app) → paid
alter table orders add column if not exists payment_status text not null default 'unpaid';
alter table orders drop constraint if exists orders_payment_status_check;
alter table orders add constraint orders_payment_status_check check (payment_status in ('unpaid', 'claimed', 'paid'));
alter table orders add column if not exists payment_ref text;
alter table orders add column if not exists paid_at timestamptz;
-- The customer chose to share their live location with the shop for this order.
alter table orders add column if not exists customer_sharing boolean not null default false;

-- Latest live position per order and side (customer walking in, or shop delivering).
create table if not exists order_tracking (
  order_id   uuid not null references orders (id) on delete cascade,
  who        text not null check (who in ('customer', 'shop')),
  latitude   double precision not null,
  longitude  double precision not null,
  accuracy   real,
  updated_at timestamptz not null default now(),
  primary key (order_id, who)
);

-- ================================================================ v9: encrypted payout details

-- UPI ID and bank account number are stored encrypted (AES-256-GCM, see server/src/vault.js).
-- The old plain upi_id column is emptied at start-up after its value is encrypted.
alter table shops add column if not exists upi_id_enc text;
alter table shops add column if not exists bank_account_enc text;
alter table shops add column if not exists bank_ifsc text;
alter table shops add column if not exists bank_holder text;
alter table shops add column if not exists payout_method text not null default 'upi';
alter table shops drop constraint if exists shops_payout_method_check;
alter table shops add constraint shops_payout_method_check check (payout_method in ('upi', 'bank'));

-- ================================================================ v10: payout PIN, 24-hour hold, change log

-- Changing where customers pay needs the owner's payout PIN (bcrypt hash).
alter table shops add column if not exists payout_pin_hash text;
-- A change to existing payout details waits 24 hours (payout_pending_at) before customers use it,
-- so a real owner can cancel a change they didn't make. Values inside stay encrypted.
alter table shops add column if not exists payout_pending jsonb;
alter table shops add column if not exists payout_pending_at timestamptz;

create table if not exists payout_events (
  id         bigserial primary key,
  shop_id    uuid not null references shops (id) on delete cascade,
  kind       text not null check (kind in ('set', 'change_requested', 'change_applied', 'change_cancelled', 'wrong_pin', 'pin_set', 'pin_reset')),
  ip         text,
  created_at timestamptz not null default now()
);
create index if not exists payout_events_shop_idx on payout_events (shop_id, created_at desc);

-- ================================================================ v11: stock, purchases, profit; login PIN

-- Stock is counted in the product's base unit (g for kg/g, ml for l/ml, otherwise pc/dozen/pack).
-- null = the shop doesn't count stock for this product (it never runs out by itself).
alter table products add column if not exists stock_qty numeric(14, 3);
-- Average buying cost of one base unit (weighted over purchases), for profit.
alter table products add column if not exists avg_cost numeric(14, 6);
-- Warn the owner when stock falls to this many base units.
alter table products add column if not exists low_stock_at numeric(14, 3);

-- Every change to stock: purchases, order sales, counter sales, waste, corrections and returns.
create table if not exists stock_moves (
  id         bigserial primary key,
  shop_id    uuid not null references shops (id) on delete cascade,
  product_id uuid references products (id) on delete set null,
  product_name text not null default '',
  kind       text not null check (kind in ('purchase', 'sale', 'counter_sale', 'waste', 'correction', 'return')),
  qty        numeric(14, 3) not null,          -- base units; + adds stock, - removes it
  unit_cost  numeric(14, 6),                   -- buying cost of one base unit at that moment
  amount     numeric(12, 2),                   -- money: paid for a purchase, received for a counter sale
  packs      numeric(10, 3),                   -- e.g. 2 (trays)
  pack_name  text,                             -- e.g. 'tray'
  pack_size  numeric(14, 3),                   -- base units in one pack, e.g. 30
  supplier   text,
  note       text,
  order_id   uuid references orders (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists stock_moves_shop_idx on stock_moves (shop_id, created_at desc);
create index if not exists stock_moves_product_idx on stock_moves (product_id, created_at desc);

-- 4-digit login PIN (bcrypt). Wrong tries are counted here so a restart doesn't reset them.
alter table owners add column if not exists pin_hash text;
alter table owners add column if not exists pin_fails int not null default 0;
alter table owners add column if not exists pin_locked_until timestamptz;
alter table customers add column if not exists pin_hash text;
alter table customers add column if not exists pin_fails int not null default 0;
alter table customers add column if not exists pin_locked_until timestamptz;

-- v12: shop categories the admin can add (built-in ones stay in the app), shops in "Other",
-- opening hours with automatic open/close, "ready in" time on products, pickup time and urgent service.
do $$ begin
  if exists (select 1 from information_schema.columns where table_name = 'shops' and column_name = 'category' and udt_name = 'shop_category') then
    alter table shops alter column category type text using category::text;
  end if;
  if exists (select 1 from information_schema.columns where table_name = 'catalog_items' and column_name = 'category' and udt_name = 'shop_category') then
    alter table catalog_items alter column category type text using category::text;
  end if;
end $$;

create table if not exists shop_categories (
  key        text primary key check (key ~ '^[a-z][a-z0-9_]{1,30}$'),
  names      jsonb not null default '{}'::jsonb,   -- {"en": "Tailor", "or": "ଦରଜି", ...}
  icon       text not null default 'storefront-outline',
  active     boolean not null default true,
  sort       int not null default 100,
  created_at timestamptz not null default now()
);

alter table shops add column if not exists category_request text;     -- what the owner typed under "Other"
alter table shops add column if not exists hours jsonb;               -- [{"from":"06:00","to":"14:00"}, ...] every day
alter table shops add column if not exists hours_auto boolean not null default false;
alter table shops add column if not exists hours_state boolean;       -- last state set by the timer
alter table shops add column if not exists express jsonb;             -- [{"minutes":30,"fee_type":"amount","fee":20}, ...]

alter table products add column if not exists ready_in_min int;       -- e.g. 2880 = ready in 2 days (tailor)

alter table orders add column if not exists pickup_at timestamptz;    -- when the customer will come
alter table orders add column if not exists ready_by timestamptz;     -- when the shop promises it ready
alter table orders add column if not exists express jsonb;            -- urgent option chosen
alter table orders add column if not exists express_fee numeric(10, 2) not null default 0;

-- v13: extra charge when a pickup order is paid at the shop (cash), set by the shop owner.
alter table shops add column if not exists cash_fee jsonb;            -- {"fee_type":"amount","fee":5} or {"fee_type":"percent","fee":2}
alter table orders add column if not exists cash_fee numeric(10, 2) not null default 0;
