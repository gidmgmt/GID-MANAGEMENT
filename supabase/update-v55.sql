-- v55 (approved by Jack): report medals. One row per medal won; the id (md-<staff>-<tier>-<first day of the streak>) stops a second
-- medal (and a second company message) for the same streak, even from two phones at once.
create table if not exists public.medal_awards (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  staff_id text,
  tier text,
  streak_start date,
  days int,
  awarded_on date,
  seen_at timestamptz
);
alter table public.medal_awards enable row level security;
drop policy if exists "signed-in staff" on public.medal_awards;
create policy "signed-in staff" on public.medal_awards for all to anon, authenticated
  using ((select public.gid_req_staff()) is not null) with check ((select public.gid_req_staff()) is not null);
grant select, insert, update on public.medal_awards to anon, authenticated;
revoke delete on public.medal_awards from anon, authenticated;

-- A medal is given only by the winner's own signed-in app, and only Bronze / Gold / Crown; afterwards only "seen" can change.
create or replace function private.medal_awards_guard() returns trigger
language plpgsql security definer set search_path = public, private as $$
declare me text := public.gid_req_staff();
begin
  if me is null then raise exception 'not signed in'; end if;
  if tg_op = 'INSERT' then
    if new.staff_id is distinct from me then raise exception 'a medal is given only by the winner''s own app'; end if;
    if new.tier not in ('bronze', 'gold', 'crown') then raise exception 'unknown medal'; end if;
    if new.id is distinct from ('md-' || new.staff_id || '-' || new.tier || '-' || new.streak_start::text) then raise exception 'medal id does not match'; end if;
  else
    if old.staff_id is distinct from me then raise exception 'only the winner marks a medal as seen'; end if;
    new.id := old.id; new.staff_id := old.staff_id; new.tier := old.tier; new.streak_start := old.streak_start;
    new.days := old.days; new.awarded_on := old.awarded_on; new.created_at := old.created_at;
  end if;
  return new;
end $$;
drop trigger if exists medal_awards_guard on public.medal_awards;
create trigger medal_awards_guard before insert or update on public.medal_awards for each row execute function private.medal_awards_guard();

-- The medal message on Telegram: its own heading, English then Khmer (added to the live notify_telegram function once).
do $$
declare def text; add text;
begin
  select pg_get_functiondef('public.notify_telegram()'::regprocedure) into def;
  if position('medal_awards' in def) = 0 and position('elsif new.tbl = ''welcome''' in def) > 0 then
    add := $a$elsif new.tbl = 'medal_awards' then
    msg := '🏅 <b>NEW MEDAL · មេដាយថ្មី</b>' || nl || nl || '<b>' || tg_esc(private.tg_cut(new.title, 250)) || '</b>'
      || case when coalesce(new.body, '') <> '' then nl || tg_esc(private.tg_cut(new.body, 800)) else '' end
      || case when coalesce(new.title_km, '') <> '' then nl || nl || '<b>' || tg_esc(private.tg_cut(new.title_km, 250)) || '</b>' else '' end
      || case when coalesce(new.body_km, '') <> '' then nl || tg_esc(private.tg_cut(new.body_km, 800)) else '' end
      || nl || nl || foot;

  $a$;
    def := replace(def, 'elsif new.tbl = ''welcome''', add || 'elsif new.tbl = ''welcome''');
    execute def;
  end if;
end $$;

-- Role badge (approved by Jack): the GID logo after the name of the MD, Project Managers and QS. Gold for the MD and the GOLD tag
-- (Hang Sokpanha, Taing Sivgech, Savath Sopharith); green for the others. The tag is added once and can be changed in Edit staff.
update public.staff set tags = case when coalesce(btrim(tags), '') = '' then 'GOLD' else tags || ',GOLD' end
where id in ('s31', 's33', 's35') and name in ('Savath Sopharith', 'Hang Sokpanha', 'Taing Sivgech')
  and not ((',' || coalesce(tags, '') || ',') like '%,GOLD,%');
