-- v80 (asked by Jack, 12 Dec): daily report reminders on Telegram.
--  * Before the deadline: a reminder to each person who has not sent yet.
--  * After the deadline: one message to the line manager (project PM / Head of Design), every QS and the MD
--    listing who is still missing.
--  Times (Phnom Penh): site Morning 08:30 / 09:15, site End of day 16:45 / 17:30,
--  design Mon-Fri 17:30 / 18:15, design Saturday 11:30 / 12:15. No messages on Sundays, holidays or approved leave.
--  Messages are rows in public.notifications, so the existing trigger notify_telegram sends them to Telegram.
--  Safe to run again.

create extension if not exists pg_cron;

-- approved leave covers this day? (same rule as the app: leave starts on needed_by, counts leave_days working days,
-- Sundays and holidays are skipped)
create or replace function private.gid_on_leave(p_staff text, p_day date) returns boolean
language plpgsql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare r record; d date; left_days int; guard int;
begin
  for r in select needed_by, leave_days from public.requests
           where requester_id = p_staff and type = 'Leave' and status = 'Approved' and needed_by is not null
             and needed_by::date <= p_day and needed_by::date > p_day - 200 loop
    d := r.needed_by::date; left_days := greatest(1, ceil(coalesce(r.leave_days, 1))::int); guard := 0;
    while left_days > 0 and guard < 200 loop
      guard := guard + 1;
      if extract(dow from d) <> 0 and not exists (select 1 from public.holidays h where h.date = d) then
        if d = p_day then return true; end if;
        left_days := left_days - 1;
      end if;
      d := d + 1;
      exit when d > p_day;
    end loop;
  end loop;
  return false;
end $$;

-- active staff who can sign in
create or replace function private.gid_active_staff(p_staff text) returns boolean
language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select exists (select 1 from public.staff s join private.accounts a on a.staff_id = s.id
                 where s.id = p_staff and s.left_on is null and a.status = 'active' and a.removed_at is null);
$$;

-- the messages for one step and day (nothing is sent here; used by the sender below and to preview)
-- p_step: site_m_remind, site_m_late, site_e_remind, site_e_late, design_remind, design_late
create or replace function private.gid_report_reminder_rows(p_step text, p_day date)
returns table (id text, to_id text, title text, title_km text, body text, body_km text, kind text, due text)
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
#variable_conflict use_column
declare
  d date := p_day;
  ds text := to_char(p_day, 'DD Mon');
  sess text; sess_km text; deadline text; rec record;
begin
  if extract(dow from d) = 0 or exists (select 1 from public.holidays h where h.date = d) then return; end if;

  if p_step like 'site_%' then
    sess := case when p_step like 'site_m_%' then 'Morning' else 'End of day' end;
    sess_km := case when sess = 'Morning' then 'ពេលព្រឹក' else 'ចុងថ្ងៃ' end;
    deadline := case when sess = 'Morning' then '09:00' else '17:00' end;

    create temp table if not exists _rr_miss (staff_id text, project_id text, code text, staff_name text) on commit drop;
    truncate _rr_miss;
    insert into _rr_miss
    select distinct m.staff_id, p.id, coalesce(p.code, p.name), s.name
    from public.project_members m
    join public.projects p on p.id = m.project_id
    join public.staff s on s.id = m.staff_id
    where coalesce(p.status, '') not in ('Completed', 'Removed') and p.archived_on is null and p.removed_at is null
      and s.groups ilike '%SITE%' and coalesce(s.tags, '') not ilike '%SITEMGR%'
      and private.gid_active_staff(s.id) and not private.gid_on_leave(s.id, d)
      and not exists (select 1 from public.daily_reports r
                      where r.author_id = m.staff_id and r.project_id = p.id and r.report_date = d
                        and coalesce(r.kind, 'Site') <> 'Design' and coalesce(r.session, 'End of day') = sess);

    if p_step like '%_remind' then
      for rec in select staff_id, string_agg(code, ', ' order by code) codes from _rr_miss group by staff_id loop
        id := 'rr-' || to_char(d, 'YYYYMMDD') || '-' || p_step || '-' || rec.staff_id; to_id := rec.staff_id;
        title := 'Please send your ' || sess || ' report'; title_km := 'សូមផ្ញើរបាយការណ៍' || sess_km || 'របស់អ្នក';
        body := rec.codes || ' · deadline ' || deadline; body_km := rec.codes || ' · ត្រឹមម៉ោង ' || deadline;
        kind := 'reminder'; due := ds;
        return next;
      end loop;
    else
      -- line manager = PM(s) of the project; plus every QS and the MD; never the missing person himself
      for rec in
        with rcpt as (
          select x.staff_id miss, x.code, x.staff_name, pm.id to_id
          from _rr_miss x join public.projects p on p.id = x.project_id
          join public.staff pm on pm.left_on is null and (pm.id = p.pm_id or pm.id in (
              select mm.staff_id from public.project_members mm join public.staff ps on ps.id = mm.staff_id
              where mm.project_id = p.id and (mm.role ilike '%project manager%' or ps.groups ilike '%PM%')))
          union
          select x.staff_id, x.code, x.staff_name, q.id from _rr_miss x
          join public.staff q on q.left_on is null and (q.groups ilike '%QS%' or q.tags ilike '%MD%'))
        select to_id, string_agg(code || ' · ' || staff_name, E'\n' order by code, staff_name) lines, count(*) cnt
        from rcpt where to_id <> miss group by to_id loop
        id := 'rr-' || to_char(d, 'YYYYMMDD') || '-' || p_step || '-' || rec.to_id; to_id := rec.to_id;
        title := sess || ' report not sent (' || rec.cnt || ')'; title_km := 'មិនទាន់ផ្ញើរបាយការណ៍' || sess_km || ' (' || rec.cnt || ')';
        body := rec.lines || E'\nDeadline ' || deadline; body_km := rec.lines || E'\nត្រឹមម៉ោង ' || deadline;
        kind := 'action'; due := ds;
        return next;
      end loop;
    end if;

  elsif p_step like 'design_%' then
    deadline := case when extract(dow from d) = 6 then '12:00' else '18:00' end;
    create temp table if not exists _rr_dmiss (staff_id text, staff_name text, is_head boolean) on commit drop;
    truncate _rr_dmiss;
    insert into _rr_dmiss
    select s.id, s.name, coalesce(s.tags, '') ilike '%HEAD%' from public.staff s
    where s.groups ilike '%DESIGN%' and private.gid_active_staff(s.id) and not private.gid_on_leave(s.id, d)
      and not exists (select 1 from public.daily_reports r where r.author_id = s.id and r.report_date = d and r.kind = 'Design');

    if p_step = 'design_remind' then
      for rec in select staff_id from _rr_dmiss loop
        id := 'rr-' || to_char(d, 'YYYYMMDD') || '-' || p_step || '-' || rec.staff_id; to_id := rec.staff_id;
        title := 'Please send your daily work (design report)'; title_km := 'សូមផ្ញើការងារប្រចាំថ្ងៃរបស់អ្នក (របាយការណ៍រចនា)';
        body := 'Deadline ' || deadline; body_km := 'ត្រឹមម៉ោង ' || deadline;
        kind := 'reminder'; due := ds;
        return next;
      end loop;
    else
      -- line manager = Head of Design (for the Head himself: the MD); plus every QS and the MD
      for rec in
        with rcpt as (
          select x.staff_id miss, x.staff_name, h.id to_id from _rr_dmiss x
          join public.staff h on h.left_on is null and h.groups ilike '%DESIGN%' and h.tags ilike '%HEAD%'
          union
          select x.staff_id, x.staff_name, q.id from _rr_dmiss x
          join public.staff q on q.left_on is null and (q.groups ilike '%QS%' or q.tags ilike '%MD%'))
        select to_id, string_agg(staff_name, E'\n' order by staff_name) lines, count(*) cnt
        from rcpt where to_id <> miss group by to_id loop
        id := 'rr-' || to_char(d, 'YYYYMMDD') || '-' || p_step || '-' || rec.to_id; to_id := rec.to_id;
        title := 'Design daily work not sent (' || rec.cnt || ')'; title_km := 'មិនទាន់ផ្ញើការងារប្រចាំថ្ងៃ (រចនា) (' || rec.cnt || ')';
        body := rec.lines || E'\nDeadline ' || deadline; body_km := rec.lines || E'\nត្រឹមម៉ោង ' || deadline;
        kind := 'action'; due := ds;
        return next;
      end loop;
    end if;
  end if;
end $$;

-- the sender (run by the schedules): saves the messages; notify_telegram sends them. Once per person, step and day.
create or replace function private.gid_report_reminders(p_step text) returns int
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare n int;
begin
  insert into public.notifications (id, to_id, actor_id, title, title_km, body, body_km, tbl, record_id, read, at, kind, module, due)
  select r.id, r.to_id, null, r.title, r.title_km, r.body, r.body_km, 'daily_reports', null, false, now(), r.kind, 'daily', r.due
  from private.gid_report_reminder_rows(p_step, (now() at time zone 'Asia/Phnom_Penh')::date) r
  on conflict (id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function private.gid_report_reminder_rows(text, date) from public, anon, authenticated;
revoke all on function private.gid_report_reminders(text) from public, anon, authenticated;
revoke all on function private.gid_on_leave(text, date) from public, anon, authenticated;
revoke all on function private.gid_active_staff(text) from public, anon, authenticated;

-- schedules (cron runs in UTC; Phnom Penh = UTC+7)
do $$
declare j record;
begin
  for j in select jobname from cron.job where jobname like 'gid-rr-%' loop perform cron.unschedule(j.jobname); end loop;
  perform cron.schedule('gid-rr-site-m-remind', '30 1 * * 1-6',  $c$select private.gid_report_reminders('site_m_remind')$c$);
  perform cron.schedule('gid-rr-site-m-late',   '15 2 * * 1-6',  $c$select private.gid_report_reminders('site_m_late')$c$);
  perform cron.schedule('gid-rr-site-e-remind', '45 9 * * 1-6',  $c$select private.gid_report_reminders('site_e_remind')$c$);
  perform cron.schedule('gid-rr-site-e-late',   '30 10 * * 1-6', $c$select private.gid_report_reminders('site_e_late')$c$);
  perform cron.schedule('gid-rr-design-remind', '30 10 * * 1-5', $c$select private.gid_report_reminders('design_remind')$c$);
  perform cron.schedule('gid-rr-design-late',   '15 11 * * 1-5', $c$select private.gid_report_reminders('design_late')$c$);
  perform cron.schedule('gid-rr-design-remind-sat', '30 4 * * 6', $c$select private.gid_report_reminders('design_remind')$c$);
  perform cron.schedule('gid-rr-design-late-sat',   '15 5 * * 6', $c$select private.gid_report_reminders('design_late')$c$);
end $$;
