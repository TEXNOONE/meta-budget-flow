create type public.app_role as enum ('super_admin', 'user');
create type public.lead_status as enum ('new','contacted','qualified','won','lost');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  created_at timestamptz not null default now()
);
grant select, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role app_role)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.user_roles where user_id = _user_id and role = _role) $$;

create policy "own profile read" on public.profiles for select to authenticated using (auth.uid() = id or public.has_role(auth.uid(),'super_admin'));
create policy "own profile update" on public.profiles for update to authenticated using (auth.uid() = id);
create policy "own roles read" on public.user_roles for select to authenticated using (auth.uid() = user_id or public.has_role(auth.uid(),'super_admin'));

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'));
  insert into public.user_roles (user_id, role) values (new.id, 'user');
  if lower(new.email) = 'umarovabdulatif@icloud.com' then
    insert into public.user_roles (user_id, role) values (new.id, 'super_admin') on conflict do nothing;
  end if;
  return new;
end; $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  name text not null,
  phone text,
  niche text,
  monthly_budget numeric not null default 0,
  ad_account_id text,
  notes text,
  created_at timestamptz not null default now()
);
grant select, insert, update, delete on public.clients to authenticated;
grant all on public.clients to service_role;
alter table public.clients enable row level security;
create policy "own clients" on public.clients for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  client_id uuid references public.clients(id) on delete set null,
  name text not null,
  phone text,
  email text,
  source text not null default 'manual',
  campaign text,
  status lead_status not null default 'new',
  notes text,
  meta_lead_id text,
  created_at timestamptz not null default now(),
  unique (user_id, meta_lead_id)
);
grant select, insert, update, delete on public.leads to authenticated;
grant all on public.leads to service_role;
alter table public.leads enable row level security;
create policy "own leads" on public.leads for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table public.meta_connections (
  user_id uuid primary key,
  fb_user_id text,
  fb_name text,
  access_token text not null,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
grant all on public.meta_connections to service_role;
alter table public.meta_connections enable row level security;

create table public.meta_oauth_states (
  state text primary key,
  user_id uuid not null,
  redirect_uri text not null,
  created_at timestamptz not null default now()
);
grant all on public.meta_oauth_states to service_role;
alter table public.meta_oauth_states enable row level security;