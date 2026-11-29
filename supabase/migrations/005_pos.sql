-- ERKE PAY Касса (POS): дүкенде сату, қойма қалдығы, онлайн-касса (ОФД) үшін өрістер.

-- Қойма қалдығы: null = есепке алынбайды (шексіз), сан = қалған дана.
alter table public.products add column if not exists stock integer check (stock is null or stock >= 0);

-- Сату арнасы мен касса деректері
alter table public.orders add column if not exists channel text not null default 'ONLINE' check (channel in ('ONLINE','POS'));
alter table public.orders add column if not exists cashier_id uuid references auth.users(id) on delete set null;
alter table public.orders add column if not exists paid_amount integer;
alter table public.orders add column if not exists change_amount integer;
-- Онлайн-касса (фискалды чек) — провайдер қосылғанда толтырылады
alter table public.orders add column if not exists fiscal_status text not null default 'NONE' check (fiscal_status in ('NONE','PENDING','DONE','FAILED'));
alter table public.orders add column if not exists fiscal_data jsonb;
create index if not exists orders_store_channel_idx on public.orders(store_id, channel, created_at desc);

-- Қалдықты өзгерту: p_sign = -1 сатылғанда, +1 қайтарылғанда. Қалдық 0 болса тауар қолжетімсіз болады.
create or replace function public.apply_order_stock(p_order_id uuid, p_sign int)
returns void language plpgsql security definer set search_path=public as $$
declare it record; pr public.products;
begin
  for it in select product_id, sum(quantity)::int q from public.order_items where order_id = p_order_id and product_id is not null group by product_id loop
    select * into pr from public.products where id = it.product_id for update;
    if pr.id is null or pr.stock is null then continue; end if;
    if p_sign < 0 and pr.stock < it.q then raise exception 'Қоймада жеткіліксіз: % (қалғаны % дана)', pr.name, pr.stock; end if;
    update public.products set stock = pr.stock + p_sign * it.q,
      is_available = case when pr.stock + p_sign * it.q = 0 then false when p_sign > 0 and pr.stock = 0 then true else is_available end
    where id = pr.id;
  end loop;
end $$;
revoke all on function public.apply_order_stock(uuid,int) from public, anon, authenticated;

-- Онлайн заказ (ERKE MD): енді қалдық та азаяды
create or replace function public.place_order(
  p_customer_key uuid, p_store_slug text, p_items jsonb,
  p_customer_name text, p_customer_phone text,
  p_delivery_method text, p_delivery_address text, p_delivery_details jsonb,
  p_delivery_time text, p_payment_method text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_store uuid; v_order public.orders; v_sub int := 0; v_fee int; it jsonb; pr public.products; q int;
begin
  if p_customer_key is null then raise exception 'customer_key required'; end if;
  select id into v_store from public.stores where slug = p_store_slug and is_active;
  if v_store is null then raise exception 'Дүкен табылмады'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then raise exception 'Себет бос'; end if;
  if p_delivery_method not in ('post','taxi','taxi2') then raise exception 'Жеткізу тәсілі қате'; end if;
  v_fee := case p_delivery_method when 'post' then 1000 when 'taxi' then 500 else 0 end;
  for it in select * from jsonb_array_elements(p_items) loop
    q := (it->>'qty')::int;
    if q is null or q < 1 or q > 99 then raise exception 'Саны қате'; end if;
    select * into pr from public.products where store_id = v_store and slug = it->>'slug';
    if pr.id is null then raise exception 'Тауар табылмады: %', it->>'slug'; end if;
    if not pr.is_available then raise exception 'Қолжетімсіз тауар: %', pr.name; end if;
    v_sub := v_sub + pr.price * q;
  end loop;
  insert into public.orders(customer_id, customer_key, store_id, subtotal, delivery_fee, total, payment_method,
    customer_name, customer_phone, delivery_method, delivery_address, delivery_details, delivery_time)
  values (auth.uid(), p_customer_key, v_store, v_sub, v_fee, v_sub + v_fee, left(p_payment_method,40),
    left(p_customer_name,120), left(p_customer_phone,40), p_delivery_method, left(p_delivery_address,300), coalesce(p_delivery_details,'{}'::jsonb), left(p_delivery_time,60))
  returning * into v_order;
  for it in select * from jsonb_array_elements(p_items) loop
    q := (it->>'qty')::int;
    select * into pr from public.products where store_id = v_store and slug = it->>'slug';
    insert into public.order_items(order_id, product_id, product_slug, product_name, price, quantity, subtotal)
    values (v_order.id, pr.id, pr.slug, pr.name, pr.price, q, pr.price * q);
  end loop;
  perform public.apply_order_stock(v_order.id, -1);
  insert into public.order_status_history(order_id, status) values (v_order.id, 'NEW');
  return jsonb_build_object('id', v_order.id, 'order_number', v_order.order_number, 'total', v_order.total, 'status', v_order.status);
end $$;

-- Статус: бас тартылса, қалдық қайтарылады
create or replace function public.set_order_status(p_order_id uuid, p_status public.order_status, p_reason text default null)
returns public.orders language plpgsql security definer set search_path=public as $$
declare o public.orders; ok boolean;
begin
  select * into o from public.orders where id = p_order_id for update;
  if o.id is null then raise exception 'Заказ табылмады'; end if;
  if not public.has_store_role(o.store_id, array['OWNER','MANAGER','STORE_MANAGER']::public.store_role[]) then raise exception 'Құқық жоқ'; end if;
  ok := (o.status='NEW' and p_status in ('ACCEPTED','CANCELLED')) or (o.status='ACCEPTED' and p_status in ('PREPARING','CANCELLED'))
     or (o.status='PREPARING' and p_status='READY') or (o.status='READY' and p_status='COMPLETED');
  if not ok then raise exception 'Статусты % → % ауыстыруға болмайды', o.status, p_status; end if;
  update public.orders set status = p_status,
    cancel_reason = case when p_status='CANCELLED' then left(p_reason,300) else cancel_reason end,
    delivery_status = case when p_status='COMPLETED' then 'DELIVERED'::public.delivery_status when p_status='READY' then 'IN_TRANSIT'::public.delivery_status else delivery_status end,
    payment_status = case when p_status='COMPLETED' and payment_method ilike '%қолма-қол%' then 'PAID'::public.payment_status else payment_status end
  where id = p_order_id returning * into o;
  if p_status = 'CANCELLED' then perform public.apply_order_stock(o.id, 1); end if;
  insert into public.order_status_history(order_id, status, changed_by) values (o.id, p_status, auth.uid());
  return o;
end $$;

-- Касса арқылы сату (ERKE PAY): бірден аяқталған әрі төленген заказ
create or replace function public.pos_sale(
  p_store_id uuid, p_items jsonb, p_payment_method text, p_paid_amount int default null,
  p_customer_name text default null, p_customer_phone text default null, p_discount int default 0)
returns public.orders language plpgsql security definer set search_path=public as $$
declare v_order public.orders; v_sub int := 0; it jsonb; pr public.products; q int; v_disc int := greatest(coalesce(p_discount,0),0); v_total int;
begin
  if not public.has_store_role(p_store_id, array['OWNER','MANAGER','STORE_MANAGER']::public.store_role[]) then raise exception 'Құқық жоқ'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 100 then raise exception 'Чек бос'; end if;
  if coalesce(btrim(p_payment_method),'') = '' then raise exception 'Төлем тәсілін таңдаңыз'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    q := (it->>'qty')::int;
    if q is null or q < 1 or q > 999 then raise exception 'Саны қате'; end if;
    select * into pr from public.products where id = (it->>'product_id')::uuid and store_id = p_store_id;
    if pr.id is null then raise exception 'Тауар табылмады'; end if;
    v_sub := v_sub + pr.price * q;
  end loop;
  if v_disc > v_sub then raise exception 'Жеңілдік сомадан көп'; end if;
  v_total := v_sub - v_disc;
  if p_payment_method ilike '%қолма-қол%' and p_paid_amount is not null and p_paid_amount < v_total then raise exception 'Берілген ақша жеткіліксіз'; end if;
  insert into public.orders(store_id, status, channel, cashier_id, subtotal, delivery_fee, total, payment_method, payment_status,
    customer_name, customer_phone, delivery_method, delivery_status, delivery_details, paid_amount, change_amount)
  values (p_store_id, 'COMPLETED', 'POS', auth.uid(), v_sub, 0, v_total, left(p_payment_method,40), 'PAID',
    nullif(left(btrim(coalesce(p_customer_name,'')),120),''), nullif(left(btrim(coalesce(p_customer_phone,'')),40),''),
    'pos', 'DELIVERED', jsonb_build_object('discount', v_disc),
    coalesce(p_paid_amount, v_total), greatest(coalesce(p_paid_amount, v_total) - v_total, 0))
  returning * into v_order;
  for it in select * from jsonb_array_elements(p_items) loop
    q := (it->>'qty')::int;
    select * into pr from public.products where id = (it->>'product_id')::uuid;
    insert into public.order_items(order_id, product_id, product_slug, product_name, price, quantity, subtotal)
    values (v_order.id, pr.id, pr.slug, pr.name, pr.price, q, pr.price * q);
  end loop;
  perform public.apply_order_stock(v_order.id, -1);
  insert into public.order_status_history(order_id, status, changed_by) values (v_order.id, 'COMPLETED', auth.uid());
  return v_order;
end $$;

-- Касса чегін қайтару (возврат): сатылым жойылмайды, REFUNDED болып белгіленеді, қалдық қайтады
create or replace function public.pos_refund(p_order_id uuid, p_reason text default null)
returns public.orders language plpgsql security definer set search_path=public as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order_id for update;
  if o.id is null or o.channel <> 'POS' then raise exception 'Касса чегі табылмады'; end if;
  if not public.has_store_role(o.store_id, array['OWNER','MANAGER']::public.store_role[]) then raise exception 'Қайтаруды тек иесі немесе менеджер жасай алады'; end if;
  if o.payment_status = 'REFUNDED' then raise exception 'Бұл чек қайтарылған'; end if;
  update public.orders set status = 'CANCELLED', payment_status = 'REFUNDED', cancel_reason = left(coalesce(p_reason,'Қайтару'),300)
  where id = o.id returning * into o;
  perform public.apply_order_stock(o.id, 1);
  insert into public.order_status_history(order_id, status, changed_by) values (o.id, 'CANCELLED', auth.uid());
  return o;
end $$;

revoke all on function public.pos_sale(uuid,jsonb,text,int,text,text,int) from public, anon;
revoke all on function public.pos_refund(uuid,text) from public, anon;
grant execute on function public.pos_sale(uuid,jsonb,text,int,text,text,int) to authenticated;
grant execute on function public.pos_refund(uuid,text) to authenticated;
