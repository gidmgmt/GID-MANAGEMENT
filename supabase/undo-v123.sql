-- GID Management System - takes away the database checks of update-v123.sql (the app keeps its own checks).
-- Use it only if staff details or settings cannot be saved, and only until the cause is fixed. No data is changed.
drop trigger if exists staff_guard on public.staff;
drop trigger if exists app_settings_guard on public.app_settings;
drop function if exists public.staff_guard();
drop function if exists public.app_settings_guard();
drop function if exists public.gid_req_roles();
notify pgrst, 'reload schema';
