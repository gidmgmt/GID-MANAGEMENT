-- v73 (asked by Jack): site visit report presentations. The slide choice (internal deck order, and what the client may see) is kept on the report.
alter table public.site_visits add column if not exists deck jsonb;
