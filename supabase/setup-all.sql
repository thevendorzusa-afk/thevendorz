-- The Vendorz: complete Supabase setup (tables + starting catalog + you as admin).
-- Paste ALL of this into Supabase → SQL Editor → New query, then click Run. Run it once, on a new project.
-- Prices in the catalog are placeholders; change them later in the admin page.

-- The Vendorz: database setup
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- Safe to run once on a fresh project.

-- ─────────────────────────────────────────────────────────────
-- Admins: people allowed into /admin (matched by login email)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.admins (
  email text primary key
);

-- The real check lives in a private schema (not reachable through the API); public.is_admin() just asks it.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;

create or replace function private.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function private.is_admin() from public;
grant execute on function private.is_admin() to anon, authenticated;

create or replace function public.is_admin()
returns boolean
language sql stable security invoker set search_path = public
as $$ select private.is_admin(); $$;

-- ─────────────────────────────────────────────────────────────
-- Settings (one row): delivery pricing and site-wide text
-- ─────────────────────────────────────────────────────────────
create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  local_delivery_fee_cents int not null default 2500,     -- local Brooklyn delivery under the free threshold
  free_delivery_min_bags int not null default 100,        -- free local delivery at this many bags
  free_delivery_min_cents int not null default 0,         -- ...or at this order subtotal (0 = off)
  local_zip_prefixes text[] not null default '{112}',     -- ZIPs that count as local (112xx = Brooklyn)
  shipping_base_cents int not null default 2500,          -- shipping outside Brooklyn: base per order
  shipping_per_bag_cents int not null default 75,         -- plus this per goodie bag (stickers/ribbons ship at the base fee)
  shipping_enabled boolean not null default true,
  announcement text default '',                           -- scrolling banner text, separated by |
  updated_at timestamptz not null default now()
);
insert into public.settings (id, announcement) values
  (1, 'Custom Purim stickers and ribbons now taking orders|Your text, your logo, or our designs|Free local delivery in Brooklyn on 100+ bags|Shipping available outside Brooklyn')
on conflict (id) do nothing;

-- ─────────────────────────────────────────────────────────────
-- Seasons: Purim, Simchat Torah, Year-round events, ...
-- status: open (can order) | coming_soon (shown, can't order) | hidden
-- ─────────────────────────────────────────────────────────────
create table if not exists public.seasons (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  tagline text default '',
  description text default '',
  order_deadline date,
  status text not null default 'hidden' check (status in ('open','coming_soon','hidden')),
  is_featured boolean not null default false,             -- the one shown big on the homepage
  color text not null default 'pink' check (color in ('pink','sun','mint','tomato','blue')),
  sort int not null default 0,
  created_at timestamptz not null default now()
);
-- only one featured season at a time
create unique index if not exists one_featured_season on public.seasons (is_featured) where is_featured;

-- ─────────────────────────────────────────────────────────────
-- Products
-- ─────────────────────────────────────────────────────────────
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  name text not null,
  subtitle text default '',
  description text default '',
  contents text[] not null default '{}',                  -- bullet list of what's inside
  unit text not null default 'bag',                       -- what one piece is called: bag, sticker, yard...
  pricing text not null default 'per_unit' check (pricing in ('per_unit','packs')),
  price_cents int not null default 0 check (price_cents >= 0),   -- per piece (pricing = per_unit)
  min_qty int not null default 50 check (min_qty >= 1),          -- minimum pieces (pricing = per_unit)
  deal jsonb,                                            -- optional multi-buy price for per_unit: {"qty":4,"price_cents":2500}
  unit_note text default '',                             -- e.g. "12 stickers per sheet"
  price_visible boolean not null default false,          -- show the price even before online ordering opens
  packs jsonb not null default '[]',                     -- pricing = packs: [{"qty":50,"label":"50 stickers","price_cents":2500}]
  option_groups jsonb not null default '[]',             -- [{"key":"size","label":"Size","choices":[{"label":"2\" round","extra_cents":0}]}]
                                                         --   extra_cents = added per piece
  design_modes text[] not null default '{}',             -- any of: text, upload, template  (empty = not customizable)
  text_label text default 'Your text',
  text_max int not null default 60,
  templates jsonb not null default '[]',                 -- [{"name":"Crown","image_url":"..."}]
  requires_proof boolean not null default false,         -- orders with this item get a proof step
  badge text default '',                                  -- e.g. "Most ordered"
  image_url text default '',
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists products_season on public.products (season_id, sort);

-- ─────────────────────────────────────────────────────────────
-- Orders
-- ─────────────────────────────────────────────────────────────
create sequence if not exists public.order_number_seq start 1001;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text unique not null default ('VZ-' || nextval('public.order_number_seq')),
  status text not null default 'pending_payment' check (status in (
    'pending_payment','paid','proof_sent','approved','packing','ready','out_for_delivery','shipped','delivered','cancelled','refunded')),
  needs_proof boolean not null default false,
  proof_url text default '',                              -- link to the proof you sent (optional)
  customer_name text not null,
  email text not null,
  phone text default '',
  organization text default '',
  needed_by date,
  notes text default '',
  delivery_method text not null check (delivery_method in ('local','shipping')),
  total_bags int not null default 0,
  subtotal_cents int not null default 0,
  delivery_cents int not null default 0,
  total_cents int not null default 0,
  amount_paid_cents int,
  stripe_session_id text unique,
  stripe_payment_intent text,
  ship_name text default '',
  ship_address jsonb,                                     -- {line1,line2,city,state,postal_code,country}
  tracking_carrier text default '',
  tracking_number text default '',
  admin_notes text default '',
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists orders_created on public.orders (created_at desc);
create index if not exists orders_status on public.orders (status);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  season_name text default '',
  unit text default 'bag',
  unit_price_cents int not null,                          -- price of one piece, or one pack
  quantity int not null check (quantity > 0),             -- number of pieces, or number of packs
  pack_qty int,                                           -- pieces per pack (null = sold by the piece)
  pack_label text default '',
  total_units int not null default 0,                     -- pieces in total
  choices jsonb not null default '{}',                    -- {"Size":"2\" round","Color":"Gold"}
  design jsonb,                                           -- {"mode":"text","text":"..."} | {"mode":"upload","path":"..."} | {"mode":"template","template":"Crown","text":"..."}
  line_total_cents int not null
);
create index if not exists order_items_order on public.order_items (order_id);

create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders for each row execute function public.touch_updated_at();
drop trigger if exists settings_touch on public.settings;
create trigger settings_touch before update on public.settings for each row execute function public.touch_updated_at();

-- ─────────────────────────────────────────────────────────────
-- Row level security
--   Public (website visitors): read visible seasons, active products, settings.
--   Admins: everything.
--   Orders are written only by the server functions (service role), never by the browser.
-- ─────────────────────────────────────────────────────────────
-- Table access (newer Supabase projects grant nothing by default). Row level security below decides which rows.
grant usage on schema public to anon, authenticated, service_role;
grant select on public.settings, public.seasons, public.products to anon;
grant select on public.settings, public.seasons, public.products, public.admins, public.orders, public.order_items to authenticated;
grant update on public.settings to authenticated;
grant insert, update, delete on public.seasons, public.products to authenticated;
grant insert, update, delete on public.orders, public.order_items to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on sequence public.order_number_seq to service_role, authenticated;

alter table public.admins      enable row level security;
alter table public.settings    enable row level security;
alter table public.seasons     enable row level security;
alter table public.products    enable row level security;
alter table public.orders      enable row level security;
alter table public.order_items enable row level security;

drop policy if exists "admins read self" on public.admins;
create policy "admins read self" on public.admins for select using (public.is_admin());

drop policy if exists "settings public read" on public.settings;
create policy "settings public read" on public.settings for select using (true);
drop policy if exists "settings admin write" on public.settings;
create policy "settings admin write" on public.settings for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists "seasons public read" on public.seasons;
create policy "seasons public read" on public.seasons for select using (status <> 'hidden' or public.is_admin());
drop policy if exists "seasons admin write" on public.seasons;
create policy "seasons admin write" on public.seasons for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "products public read" on public.products;
create policy "products public read" on public.products for select using (
  public.is_admin() or (active and exists (
    select 1 from public.seasons s where s.id = season_id and s.status <> 'hidden')));
drop policy if exists "products admin write" on public.products;
create policy "products admin write" on public.products for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "orders admin all" on public.orders;
create policy "orders admin all" on public.orders for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "order_items admin all" on public.order_items;
create policy "order_items admin all" on public.order_items for all using (public.is_admin()) with check (public.is_admin());

-- ─────────────────────────────────────────────────────────────
-- Product photo storage (public read, admin upload)
-- ─────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public) values ('product-images', 'product-images', true)
on conflict (id) do nothing;

drop policy if exists "product images admin upload" on storage.objects;
create policy "product images admin upload" on storage.objects for insert
  with check (bucket_id = 'product-images' and public.is_admin());
drop policy if exists "product images admin update" on storage.objects;
create policy "product images admin update" on storage.objects for update
  using (bucket_id = 'product-images' and public.is_admin());
drop policy if exists "product images admin delete" on storage.objects;
create policy "product images admin delete" on storage.objects for delete
  using (bucket_id = 'product-images' and public.is_admin());

-- ─────────────────────────────────────────────────────────────
-- Customer artwork (private). Uploaded by the upload-artwork function; only admins can view.
-- ─────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('customer-artwork', 'customer-artwork', false, 10485760,
        array['image/png','image/jpeg','image/webp','image/heic','image/heif','application/pdf'])
on conflict (id) do nothing;

drop policy if exists "artwork admin read" on storage.objects;
create policy "artwork admin read" on storage.objects for select
  using (bucket_id = 'customer-artwork' and public.is_admin());

-- ───────────── starting catalog ─────────────
-- Starting catalog for The Vendorz. Generated from seed-data.json.
-- Run AFTER schema.sql. Purim / Year-round prices are placeholders: edit them in /admin.

with s as (
  insert into public.seasons (slug,name,tagline,description,order_deadline,status,is_featured,color,sort)
  values ('purim','Purim','Custom stickers and ribbon for your mishloach manot','Stickers and ribbon printed with your name, your shul''s logo, or one of our designs. You approve a proof before we print.',null,'open',true,'pink',1)
  on conflict (slug) do update set name = excluded.name
  returning id
)
insert into public.products (season_id,name,subtitle,description,contents,unit,pricing,price_cents,min_qty,deal,unit_note,price_visible,packs,option_groups,design_modes,text_label,text_max,templates,requires_proof,badge,image_url,sort)
select s.id, p.* from s, (values
  ('Custom Stickers','2.5" round, 12 per sheet','Round stickers for mishloach manot, bags and boxes. Type your text, send your logo, or pick one of our designs.',array['2.5" round stickers, 12 on a sheet','$8 a sheet, or 4 sheets for $25','We send a proof before printing']::text[],'sheet','per_unit',800,1,'{"qty":4,"price_cents":2500}'::jsonb,'12 stickers per sheet',true,'[]'::jsonb,'[]'::jsonb,array['text','upload','template']::text[],'Sticker text',60,'[{"name":"Happy Purim crown","image_url":"assets/img/templates/crown.svg"},{"name":"Purim Sameach mask","image_url":"assets/img/templates/mask.svg"},{"name":"A Freilichen Purim","image_url":"assets/img/templates/classic.svg"}]'::jsonb,true,'Sale: 4 sheets for $25','assets/img/product-stickers.svg?v=2',1),
  ('Custom Ribbon','Printed with your name or message','Ribbon printed with your text or logo, sold by the roll. Pick the color and width.',array['5/8", 1" or 1.5" wide','25, 50 or 100-yard rolls','We send a proof before printing']::text[],'yard','packs',0,1,null::jsonb,'',false,'[{"qty":25,"label":"25-yard roll","price_cents":3000},{"qty":50,"label":"50-yard roll","price_cents":5000},{"qty":100,"label":"100-yard roll","price_cents":9000}]'::jsonb,'[{"key":"width","label":"Width","choices":[{"label":"5/8\"","extra_cents":0},{"label":"1\"","extra_cents":10},{"label":"1.5\"","extra_cents":20}]},{"key":"color","label":"Ribbon color","choices":[{"label":"White","extra_cents":0},{"label":"Gold","extra_cents":0},{"label":"Silver","extra_cents":0},{"label":"Royal blue","extra_cents":0},{"label":"Navy","extra_cents":0},{"label":"Red","extra_cents":0},{"label":"Pink","extra_cents":0},{"label":"Purple","extra_cents":0},{"label":"Black","extra_cents":0}]}]'::jsonb,array['text','upload']::text[],'Ribbon text',40,'[]'::jsonb,true,'','assets/img/product-ribbon.svg?v=2',2)
) as p(name,subtitle,description,contents,unit,pricing,price_cents,min_qty,deal,unit_note,price_visible,packs,option_groups,design_modes,text_label,text_max,templates,requires_proof,badge,image_url,sort);

with s as (
  insert into public.seasons (slug,name,tagline,description,order_deadline,status,is_featured,color,sort)
  values ('events','Year-round events','Goodie bags for bar mitzvahs, school events and camps','Goodie bags for a simcha or an event, any time of year. Tell us the date and how many kids.',null,'open',false,'mint',2)
  on conflict (slug) do update set name = excluded.name
  returning id
)
insert into public.products (season_id,name,subtitle,description,contents,unit,pricing,price_cents,min_qty,deal,unit_note,price_visible,packs,option_groups,design_modes,text_label,text_max,templates,requires_proof,badge,image_url,sort)
select s.id, p.* from s, (values
  ('Event Goodie Bag','For simchas, schools and camps','A full bag for kids'' events, packed and delivered.',array['1 drink','2 snacks','2 brand-packaged candies','1 small prize','Drawstring bag']::text[],'bag','per_unit',1000,50,null::jsonb,'',false,'[]'::jsonb,'[]'::jsonb,array[]::text[],'Your text',60,'[]'::jsonb,false,'','assets/img/photo-9041.jpg',1),
  ('Candy Bag','Candy only','A clear bag of candy. Works as a party favor or an add-on.',array['Premium candy mix']::text[],'bag','per_unit',500,50,null::jsonb,'',false,'[]'::jsonb,'[]'::jsonb,array[]::text[],'Your text',60,'[]'::jsonb,false,'','assets/img/photo-9048.jpg',2)
) as p(name,subtitle,description,contents,unit,pricing,price_cents,min_qty,deal,unit_note,price_visible,packs,option_groups,design_modes,text_label,text_max,templates,requires_proof,badge,image_url,sort);

with s as (
  insert into public.seasons (slug,name,tagline,description,order_deadline,status,is_featured,color,sort)
  values ('simchat-torah','Simchat Torah','Goodie bags for the kids on Simchat Torah','Peckalach, Classic and Deluxe bags for the whole shul.',null,'coming_soon',false,'sun',3)
  on conflict (slug) do update set name = excluded.name
  returning id
)
insert into public.products (season_id,name,subtitle,description,contents,unit,pricing,price_cents,min_qty,deal,unit_note,price_visible,packs,option_groups,design_modes,text_label,text_max,templates,requires_proof,badge,image_url,sort)
select s.id, p.* from s, (values
  ('Peckalach','The standard bag','',array['1 snack','1 mini snack','1 drink','2 brand-packaged candies']::text[],'bag','per_unit',800,50,null::jsonb,'',false,'[]'::jsonb,'[]'::jsonb,array[]::text[],'Your text',60,'[]'::jsonb,false,'Standard','assets/img/photo-9035.jpg',1),
  ('Classic','Goodie bag','',array['1 specialty snack','2 snacks','2 mini snacks','1 drink','3 brand-packaged candies','1 specialty candy','Loose candy & 1 small prize']::text[],'bag','per_unit',2000,50,null::jsonb,'',false,'[]'::jsonb,'[]'::jsonb,array[]::text[],'Your text',60,'[]'::jsonb,false,'Most ordered','assets/img/photo-9041.jpg',2),
  ('Deluxe','VIP top tier','',array['2 specialty snacks','3 snacks & 3 mini snacks','1 drink','4 brand-packaged candies','2 specialty candies','1 small prize & 1 big prize','Custom logo drawstring bag']::text[],'bag','per_unit',3000,50,null::jsonb,'',false,'[]'::jsonb,'[]'::jsonb,array[]::text[],'Your text',60,'[]'::jsonb,false,'VIP','assets/img/photo-1330.jpg',3)
) as p(name,subtitle,description,contents,unit,pricing,price_cents,min_qty,deal,unit_note,price_visible,packs,option_groups,design_modes,text_label,text_max,templates,requires_proof,badge,image_url,sort);

-- ───────────── admins (people who can sign in to /admin) ─────────────
insert into public.admins (email) values ('thevendorzusa@gmail.com') on conflict do nothing;
