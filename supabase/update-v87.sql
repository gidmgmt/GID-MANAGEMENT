-- GID Management System · update v87: delete a site assessment forever (decided by Jack, 16 Dec 2026)
--   * only the MD or the System Admin (private.gid_can_closeout), only from "Removed assessments" (removed_at set),
--     with a reason. The row is deleted; its photos and signatures are listed in private.file_trash and the
--     gid-files Edge Function (service role) deletes the files, then marks them done.
--   * one activity-log line is written; older activity-log lines of the record are kept (history).
-- Safe to run more than once.

-- files waiting to be deleted by gid-files (refs 'gd:<id>', 'od:<id>' or a Supabase storage URL)
create table if not exists private.file_trash (
  ref text primary key,
  src text not null,
  staff_id text,
  added_at timestamptz default now()
);
revoke all on private.file_trash from public, anon, authenticated;

-- the work itself (not callable from the app; public.gid_sa_delete checks who is asking first)
create or replace function private.gid_sa_delete_do(p_id text, s text, p_reason text)
returns json language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare a public.site_assessments; refs text[]; cnt int;
begin
  select * into a from public.site_assessments where id = p_id for update;
  if a.id is null then raise exception 'not_found'; end if;
  if a.removed_at is null then raise exception 'not_removed'; end if;
  if coalesce(btrim(p_reason), '') = '' then raise exception 'no_reason'; end if;

  -- every photo of every item, plus the two signatures (data: pictures were never uploaded, skip them)
  select coalesce(array_agg(distinct r), array[]::text[]) into refs from (
    select ph.v as r
    from jsonb_each(case when jsonb_typeof(a.items) = 'object' then a.items else '{}'::jsonb end) it(k, val)
    cross join lateral jsonb_array_elements_text(
      case when jsonb_typeof(it.val) = 'object' and jsonb_typeof(it.val->'photos') = 'array' then it.val->'photos' else '[]'::jsonb end) ph(v)
    union all select a.signoff->>'gid_sig' where jsonb_typeof(a.signoff) = 'object'
    union all select a.signoff->>'cl_sig'  where jsonb_typeof(a.signoff) = 'object'
  ) x
  where r is not null and btrim(r) <> '' and r not like 'data:%';

  -- a photo that another assessment also uses is never deleted
  insert into private.file_trash (ref, src, staff_id)
  select r, 'sa:' || coalesce(a.sa_no, a.id), s from unnest(refs) r
  where not exists (select 1 from public.site_assessments o where o.id <> p_id
                    and (o.items::text like '%' || to_json(r)::text || '%' or o.signoff::text like '%' || to_json(r)::text || '%'))
  on conflict do nothing;
  cnt := coalesce(array_length(refs, 1), 0);

  delete from public.notifications where record_id = p_id;
  insert into public.audit_log (id, at, actor_id, action, tbl, record_id, summary)
  values (gen_random_uuid()::text, now(), s, 'Deleted forever', 'site_assessments', p_id,
          coalesce(a.sa_no, p_id) || ' deleted forever (' || cnt || ' photos): ' || btrim(p_reason));
  delete from public.site_assessments where id = p_id;
  return json_build_object('ok', true, 'sa_no', a.sa_no, 'photos', cnt);
end $$;

-- called by the app (Removed assessments → Delete forever); only the MD / System Admin of a valid session
create or replace function public.gid_sa_delete(p_id text, p_reason text) returns json
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare s text := public.gid_req_staff();
begin
  if s is null then raise exception 'not_signed_in'; end if;
  if not private.gid_can_closeout(s) then raise exception 'not_allowed'; end if;
  return private.gid_sa_delete_do(p_id, s, p_reason);
end $$;

-- for the gid-files Edge Function only (service role): list files to delete, then mark them done
create or replace function public.gid_file_trash_list(p_limit int default 200)
returns table(ref text, src text) language sql stable security definer set search_path = pg_catalog, public, private, pg_temp as $$
  select t.ref, t.src from private.file_trash t order by t.added_at, t.ref limit greatest(1, least(coalesce(p_limit, 200), 1000));
$$;
create or replace function public.gid_file_trash_done(p_refs text[]) returns int
language plpgsql security definer set search_path = pg_catalog, public, private, pg_temp as $$
declare cnt int;
begin
  delete from private.file_trash where ref = any(coalesce(p_refs, array[]::text[]));
  get diagnostics cnt = row_count;
  return cnt;
end $$;

revoke all on function private.gid_sa_delete_do(text, text, text) from public, anon, authenticated;
revoke all on function public.gid_sa_delete(text, text) from public;
grant execute on function public.gid_sa_delete(text, text) to anon, authenticated;
revoke all on function public.gid_file_trash_list(int) from public, anon, authenticated;
revoke all on function public.gid_file_trash_done(text[]) from public, anon, authenticated;
grant execute on function public.gid_file_trash_list(int) to service_role;
grant execute on function public.gid_file_trash_done(text[]) to service_role;

notify pgrst, 'reload schema';
