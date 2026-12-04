-- v39 (asked by Jack): a task can be for a project that is not in the system yet: its name is kept in project_name.
alter table public.tasks add column if not exists project_name text;
