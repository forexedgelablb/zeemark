-- One-time invitation for the designated first ZEEMARK Lebanon administrator.
-- The invite endpoint can send only this pre-authorized address; the user must
-- accept the email invitation and set a password before the claim endpoint grants app_metadata.
create table if not exists public.zeemark_first_admin_bootstrap (
  singleton boolean primary key default true check (singleton),
  admin_email text not null check (admin_email = lower(btrim(admin_email))),
  invite_requested_at timestamptz,
  claimed_user_id uuid references auth.users(id) on delete restrict,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  check ((claimed_user_id is null) = (claimed_at is null)),
  check (claimed_at is null or invite_requested_at is not null)
);

insert into public.zeemark_first_admin_bootstrap(singleton,admin_email)
values (true,'forexedgelablb@gmail.com')
on conflict (singleton) do nothing;

alter table public.zeemark_first_admin_bootstrap enable row level security;
revoke all on public.zeemark_first_admin_bootstrap from public, anon, authenticated;
grant all on public.zeemark_first_admin_bootstrap to service_role;
