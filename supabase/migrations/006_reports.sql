-- ERKE PAY ішкі есебі: өзіндік құн, ҚҚС мөлшерлемесі, шығындар журналы.
-- Өзіндік құн клиенттерге көрінбеуі үшін products кестесіне емес, бөлек кестелерге жазылады
-- (products пен order_items-ті клиенттер де оқи алады).

-- ҚҚС мөлшерлемесі, %. 0 = ҚҚС төлеуші емес. 2026 жылдан ҚР-да негізгі мөлшерлеме 16%.
alter table public.stores add column if not exists vat_rate numeric(5,2) not null default 0
  check (vat_rate >= 0 and vat_rate < 100);

-- Тауардың ағымдағы өзіндік құны (сатып алу бағасы), бір дана үшін, ₸
create table if not exists public.product_costs(
  product_id uuid primary key references public.products(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  cost_price integer not null check (cost_price >= 0),
  updated_by uuid default auth.uid() references auth.users(id) on delete set null,
  updated_at timestamptz not null default now());
create index if not exists product_costs_store_idx on public.product_costs(store_id);

-- store_id әрқашан тауардың өз дүкенінен алынады (басқа дүкеннің тауарына құн жазу мүмкін емес)
create or replace function public.product_costs_fill()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  select store_id into new.store_id from public.products where id = new.product_id;
  if new.store_id is null then raise exception 'Тауар табылмады'; end if;
  new.updated_at := now(); new.updated_by := auth.uid();
  return new;
end $$;
drop trigger if exists product_costs_fill on public.product_costs;
create trigger product_costs_fill before insert or update on public.product_costs
  for each row execute function public.product_costs_fill();

-- Сатылған сәттегі өзіндік құн (кейін баға өзгерсе де, бұрынғы пайда дұрыс қалады)
create table if not exists public.order_item_costs(
  order_item_id uuid primary key references public.order_items(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  unit_cost integer not null check (unit_cost >= 0),
  created_at timestamptz not null default now());
create index if not exists order_item_costs_store_idx on public.order_item_costs(store_id, created_at desc);

create or replace function public.order_item_cost_snapshot()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.product_id is null then return new; end if;
  insert into public.order_item_costs(order_item_id, order_id, store_id, unit_cost, created_at)
  select new.id, new.order_id, o.store_id, pc.cost_price, o.created_at
  from public.orders o join public.product_costs pc on pc.product_id = new.product_id
  where o.id = new.order_id
  on conflict (order_item_id) do nothing;
  return new;
end $$;
drop trigger if exists order_item_cost_snapshot on public.order_items;
create trigger order_item_cost_snapshot after insert on public.order_items
  for each row execute function public.order_item_cost_snapshot();

-- Шығындар журналы (жалға алу, жарық, жалақы, тауар сатып алу т.б.)
create table if not exists public.expenses(
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  spent_on date not null default current_date,
  category text not null check (char_length(category) between 1 and 60),
  amount integer not null check (amount > 0),
  note text check (note is null or char_length(note) <= 300),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now());
create index if not exists expenses_store_idx on public.expenses(store_id, spent_on desc);

alter table public.product_costs enable row level security;
alter table public.order_item_costs enable row level security;
alter table public.expenses enable row level security;

-- Өзіндік құнды иесі, менеджер, бухгалтер көреді; иесі мен менеджер өзгертеді
drop policy if exists "finance read product costs" on public.product_costs;
create policy "finance read product costs" on public.product_costs for select to authenticated
  using (public.has_store_role(store_id, array['OWNER','MANAGER','ACCOUNTANT']::public.store_role[]));
drop policy if exists "managers write product costs" on public.product_costs;
create policy "managers write product costs" on public.product_costs for all to authenticated
  using (public.has_store_role(store_id, array['OWNER','MANAGER']::public.store_role[]))
  with check (public.has_store_role(store_id, array['OWNER','MANAGER']::public.store_role[]));

-- Сату сәтіндегі құнды тек оқуға болады (оны триггер жазады)
drop policy if exists "finance read order item costs" on public.order_item_costs;
create policy "finance read order item costs" on public.order_item_costs for select to authenticated
  using (public.has_store_role(store_id, array['OWNER','MANAGER','ACCOUNTANT']::public.store_role[]));

drop policy if exists "finance manage expenses" on public.expenses;
create policy "finance manage expenses" on public.expenses for all to authenticated
  using (public.has_store_role(store_id, array['OWNER','MANAGER','ACCOUNTANT']::public.store_role[]))
  with check (public.has_store_role(store_id, array['OWNER','MANAGER','ACCOUNTANT']::public.store_role[]));

revoke all on function public.product_costs_fill() from public, anon, authenticated;
revoke all on function public.order_item_cost_snapshot() from public, anon, authenticated;
