-- ERKE PAY CRM: клиенттер, жазбалар, тапсырмалар және тапсырыс статистикасы.
-- Тек жаңа нысандар мен баған қосылады; осы файлды алдымен қарап шығыңыз.

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  full_name text not null default '',
  phone text not null,
  user_id uuid references auth.users(id) on delete set null,
  source text not null default 'ONLINE' check (source in ('ONLINE','WHATSAPP','INSTAGRAM','IN_STORE','OTHER')),
  tags text[] not null default '{}',
  birthday date,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, phone)
);
create index customers_store_name_idx on public.customers(store_id, full_name);
create index customers_store_created_idx on public.customers(store_id, created_at desc);
create trigger t_customers_upd before update on public.customers
  for each row execute function public.touch_updated_at();

alter table public.orders add column crm_customer_id uuid references public.customers(id) on delete set null;
create index orders_crm_customer_idx on public.orders(crm_customer_id, created_at desc);

create or replace function public.link_order_crm_customer() returns trigger
language plpgsql security definer set search_path=public as $$
declare v_customer uuid; v_phone text;
begin
  v_phone := nullif(btrim(new.customer_phone), '');
  if v_phone is null then
    new.crm_customer_id := null;
    return new;
  end if;
  insert into public.customers(store_id, full_name, phone, user_id, source)
  values (new.store_id, coalesce(nullif(btrim(new.customer_name), ''), 'Клиент'), v_phone, new.customer_id, 'ONLINE')
  on conflict (store_id, phone) do update
    set full_name = case when public.customers.full_name = '' then excluded.full_name else public.customers.full_name end,
        user_id = coalesce(public.customers.user_id, excluded.user_id)
  returning id into v_customer;
  new.crm_customer_id := v_customer;
  return new;
end $$;
create trigger orders_link_crm_customer before insert on public.orders
  for each row execute function public.link_order_crm_customer();

-- Қолданыстағы тапсырыстарға телефон бойынша клиент жазбасын қосу.
with order_customers as (
  insert into public.customers(store_id, full_name, phone, user_id, source)
  select distinct on (o.store_id, btrim(o.customer_phone))
    o.store_id, coalesce(nullif(btrim(o.customer_name), ''), 'Клиент'), btrim(o.customer_phone), o.customer_id, 'ONLINE'
  from public.orders o
  where nullif(btrim(o.customer_phone), '') is not null
  order by o.store_id, btrim(o.customer_phone), o.created_at desc
  on conflict (store_id, phone) do nothing
  returning id, store_id, phone
)
update public.orders o set crm_customer_id = c.id
from public.customers c
where o.crm_customer_id is null and c.store_id = o.store_id and c.phone = btrim(o.customer_phone)
  and nullif(btrim(o.customer_phone), '') is not null;

create table public.customer_notes (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete restrict,
  text text not null,
  created_at timestamptz not null default now()
);
create index customer_notes_customer_idx on public.customer_notes(customer_id, created_at desc);

create table public.crm_tasks (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  title text not null,
  due_at timestamptz not null,
  is_done boolean not null default false,
  assigned_to uuid references auth.users(id) on delete set null,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index crm_tasks_store_due_idx on public.crm_tasks(store_id, is_done, due_at);

create or replace function public.check_crm_task_customer_store() returns trigger
language plpgsql set search_path=public as $$
begin
  if new.customer_id is not null and not exists (
    select 1 from public.customers c where c.id = new.customer_id and c.store_id = new.store_id
  ) then raise exception 'Клиент осы дүкенге тиесілі емес'; end if;
  return new;
end $$;
create trigger crm_tasks_customer_store before insert or update of customer_id, store_id on public.crm_tasks
  for each row execute function public.check_crm_task_customer_store();

alter table public.customers enable row level security;
alter table public.customer_notes enable row level security;
alter table public.crm_tasks enable row level security;

create policy "active store members manage crm customers" on public.customers
  for all to authenticated
  using (exists (select 1 from public.store_members m where m.store_id = customers.store_id and m.user_id = auth.uid() and m.status = 'ACTIVE'))
  with check (exists (select 1 from public.store_members m where m.store_id = customers.store_id and m.user_id = auth.uid() and m.status = 'ACTIVE'));
create policy "active store members manage customer notes" on public.customer_notes
  for all to authenticated
  using (exists (select 1 from public.customers c join public.store_members m on m.store_id = c.store_id
    where c.id = customer_notes.customer_id and m.user_id = auth.uid() and m.status = 'ACTIVE'))
  with check (author_id = auth.uid() and exists (select 1 from public.customers c join public.store_members m on m.store_id = c.store_id
    where c.id = customer_notes.customer_id and m.user_id = auth.uid() and m.status = 'ACTIVE'));
create policy "active store members manage crm tasks" on public.crm_tasks
  for all to authenticated
  using (exists (select 1 from public.store_members m where m.store_id = crm_tasks.store_id and m.user_id = auth.uid() and m.status = 'ACTIVE'))
  with check (exists (select 1 from public.store_members m where m.store_id = crm_tasks.store_id and m.user_id = auth.uid() and m.status = 'ACTIVE')
    and (customer_id is null or exists (select 1 from public.customers c where c.id = crm_tasks.customer_id and c.store_id = crm_tasks.store_id)));

create or replace view public.customer_stats with (security_invoker = true) as
select c.id as customer_id, c.store_id,
  count(o.id)::integer as orders_count,
  coalesce(sum(o.total) filter (where o.status = 'COMPLETED' and o.payment_status = 'PAID'), 0)::numeric as total_spent,
  coalesce(avg(o.total) filter (where o.status = 'COMPLETED' and o.payment_status = 'PAID'), 0)::numeric as avg_check,
  min(o.created_at) as first_order_at,
  max(o.created_at) as last_order_at
from public.customers c
left join public.orders o on o.crm_customer_id = c.id and o.store_id = c.store_id
group by c.id, c.store_id;
