-- v69 (asked by Jack): the transmittal letter is drafted by the app and can be edited before and after Submit;
-- a transmittal can be deleted (soft: removed_at, removed_by, removed_reason; the row is kept).
alter table public.transmittals add column if not exists attn text;
alter table public.transmittals add column if not exists subject text;
alter table public.transmittals add column if not exists body text;
alter table public.transmittals add column if not exists lines jsonb;
alter table public.transmittals add column if not exists edited_at timestamptz;
alter table public.transmittals add column if not exists edited_by text;
alter table public.transmittals add column if not exists removed_at timestamptz;
alter table public.transmittals add column if not exists removed_by text;
alter table public.transmittals add column if not exists removed_reason text;
