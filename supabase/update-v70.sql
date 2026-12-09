-- v70 (asked by Jack): Procurement checks stock first and orders the rest without typing a supplier or price;
-- the request is tracked to "Delivered to site"; requests carry photos; the site confirms receipt with photos.
alter table public.requests add column if not exists proc_status text;
alter table public.requests add column if not exists photos jsonb;
alter table public.requests add column if not exists received_note text;
alter table public.requests add column if not exists received_photos jsonb;
alter table public.requests add column if not exists received_by text;
alter table public.requests add column if not exists received_at timestamptz;
alter table public.purchase_orders add column if not exists delivered_photos jsonb;
