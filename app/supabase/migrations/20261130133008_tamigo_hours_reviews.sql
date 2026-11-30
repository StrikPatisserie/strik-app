-- Management-only review marks. No write to Tamigo and no payroll approval.
create table public.tamigo_hours_reviews (
  row_id text primary key check (length(row_id) between 1 and 250),
  shift_date date not null,
  employee_id uuid not null,
  revision text not null check (octet_length(revision) between 1 and 50000),
  reviewed_by uuid not null references public.profiles(id),
  actor_name text not null,
  reviewed_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references public.profiles(id),
  check ((revoked_at is null) = (revoked_by is null))
);
create index tamigo_hours_reviews_date on public.tamigo_hours_reviews(shift_date, row_id) where revoked_at is null;
create index tamigo_hours_reviews_actor on public.tamigo_hours_reviews(reviewed_by);
create index tamigo_hours_reviews_revoker on public.tamigo_hours_reviews(revoked_by) where revoked_by is not null;
alter table public.tamigo_hours_reviews enable row level security;
revoke all on public.tamigo_hours_reviews from public, anon, authenticated;
grant select, insert, update on public.tamigo_hours_reviews to service_role;
comment on table public.tamigo_hours_reviews is 'Strik management review acknowledgement for one exact source snapshot; never a Tamigo or payroll approval.';
