-- v100 (bug, Jack): a site report counts for the person whatever project it was sent from
-- (Meas Oukdom: Morning at ORCHID, End of day from "Additional Worker GPP villa" was listed as missing).
CREATE OR REPLACE FUNCTION private.gid_report_reminder_rows(p_step text, p_day date)
 RETURNS TABLE(id text, to_id text, title text, title_km text, body text, body_km text, kind text, due text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private', 'pg_temp'
AS $function$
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
                      where r.author_id = m.staff_id and r.report_date = d  -- v100: any project (also a typed "other project")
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
end $function$;
