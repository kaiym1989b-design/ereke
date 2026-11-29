-- IT бөлімінің басшысы иесімен бірдей құқыққа ие (қызметкерлер, баптаулар, қайтару, тауар өшіру т.б.),
-- бірақ Директор/Иесінің өз мүшелігін өзгерте де, өшіре де алмайды.
create or replace function public.has_store_role(p_store uuid, p_roles public.store_role[] default null) returns boolean
language sql stable security definer set search_path=public as $$
  select public.is_admin() or exists(select 1 from public.store_members m where m.store_id = p_store and m.user_id = auth.uid()
    and m.status = 'ACTIVE' and (p_roles is null or m.role = any(p_roles)
      or (m.role = 'IT_HEAD' and 'OWNER' = any(p_roles)))) $$;

-- Директор/Иесі жазбасын тек Иесінің өзі (немесе платформа әкімшісі) өзгерте алады
create or replace function public.protect_owner_membership()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or public.is_admin() then return coalesce(new, old); end if;
  if old.role = 'OWNER' and not exists(select 1 from public.store_members m where m.store_id = old.store_id
       and m.user_id = auth.uid() and m.role = 'OWNER' and m.status = 'ACTIVE') then
    raise exception 'Директор/Иесінің рөлін тек Иесінің өзі өзгерте алады';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists protect_owner_membership on public.store_members;
create trigger protect_owner_membership before update or delete on public.store_members
  for each row execute function public.protect_owner_membership();
revoke all on function public.protect_owner_membership() from public, anon, authenticated;
