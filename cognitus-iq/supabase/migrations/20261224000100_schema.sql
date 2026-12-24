-- Cognitus IQ — esquema. Regra central: nenhuma tabela é acessível pela API de dados.
-- Todo acesso passa por funções que conferem quem chama (arquivo _functions.sql).

create type public.consent_purpose as enum ('assessment', 'research');
create type public.session_mode as enum ('express', 'complete', 'advanced');
create type public.session_status as enum ('open', 'completed', 'abandoned');
create type public.item_status as enum ('active', 'under_review', 'retired');
create type public.param_status as enum ('provisional', 'calibrated');
create type public.calibration_status as enum ('draft', 'approved', 'superseded', 'rejected');
create type public.staff_role as enum ('researcher', 'admin');

create table public.staff_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role public.staff_role not null,
  created_at timestamptz not null default now()
);

create table public.consent_documents (
  purpose public.consent_purpose not null,
  version text not null,
  body text not null,
  effective_at timestamptz not null default now(),
  primary key (purpose, version)
);

create table public.consents (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  purpose public.consent_purpose not null,
  version text not null,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  foreign key (purpose, version) references public.consent_documents (purpose, version)
);
create unique index consents_one_active on public.consents (user_id, purpose) where revoked_at is null;

-- Pseudônimo de pesquisa e dados demográficos opcionais (necessários para analisar vieses).
create table public.participants (
  user_id uuid primary key references auth.users (id) on delete cascade,
  research_id uuid not null unique default gen_random_uuid(),
  sex text check (sex in ('F', 'M', 'outro')),
  education text check (education in ('fundamental', 'medio', 'superior', 'pos')),
  region text check (region in ('N', 'NE', 'CO', 'SE', 'S', 'exterior')),
  native_language text check (native_language in ('pt', 'outra')),
  updated_at timestamptz not null default now()
);

create table public.items (
  id text primary key check (id ~ '^[A-Z]{3}-[1-5]-[0-9]{2}$'),
  domain text not null check (domain in ('LOG', 'ABS', 'FLU', 'VER', 'QNT', 'VIS', 'MEM', 'VEL')),
  level smallint not null check (level between 1 and 5),
  family text not null,
  model text not null check (model in ('2PL', '3PL')),
  content_sha256 text not null,
  bank_version text not null,
  status public.item_status not null default 'active'
);

create table public.calibrations (
  id uuid primary key default gen_random_uuid(),
  status public.calibration_status not null default 'draft',
  bank_version text not null,
  source text not null,
  participants integer not null check (participants >= 0),
  payload jsonb not null,
  imported_by uuid references auth.users (id) on delete set null,
  imported_at timestamptz not null default now(),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz
);

create table public.item_parameters (
  id bigint generated always as identity primary key,
  item_id text not null references public.items (id),
  a double precision not null check (a > 0),
  b double precision not null check (b between -8 and 8),
  c double precision not null check (c >= 0 and c < 1),
  se_a double precision, se_b double precision, se_c double precision,
  n integer,
  status public.param_status not null,
  calibration_id uuid references public.calibrations (id),
  valid_from timestamptz not null default now(),
  valid_to timestamptz,
  check ((status = 'calibrated') = (calibration_id is not null)),
  check (status = 'provisional' or (n >= 200 and se_b is not null))
);
create unique index item_parameters_current on public.item_parameters (item_id) where valid_to is null;
create index item_parameters_calibration on public.item_parameters (calibration_id);

create table public.norms (
  id bigint generated always as identity primary key,
  calibration_id uuid not null references public.calibrations (id),
  mode public.session_mode not null,
  age_min smallint not null,
  age_max smallint not null check (age_max >= age_min),
  n integer not null check (n >= 200),
  scales jsonb not null,
  active boolean not null default true
);
create index norms_calibration on public.norms (calibration_id);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  mode public.session_mode not null,
  status public.session_status not null default 'open',
  age_years smallint not null check (age_years between 18 and 120),
  extended_time boolean not null default false,
  bank_version text not null,
  state jsonb not null,
  version integer not null default 1,
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);
create index sessions_user on public.sessions (user_id, started_at desc);
create unique index sessions_one_open on public.sessions (user_id) where status = 'open';

create table public.responses (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.sessions (id) on delete cascade,
  seq integer not null,
  item_id text not null references public.items (id),
  domain text not null,
  answer jsonb,
  correct boolean not null,
  valid boolean not null,
  invalid_reason text,
  rt_ms integer check (rt_ms >= 0),
  theta_before double precision not null,
  theta_after double precision not null,
  se_after double precision not null,
  params jsonb not null,
  created_at timestamptz not null default now(),
  unique (session_id, seq)
);
create index responses_item on public.responses (item_id);

create table public.results (
  session_id uuid primary key references public.sessions (id) on delete cascade,
  kind text not null check (kind in ('experimental', 'normed')),
  report jsonb not null,
  created_at timestamptz not null default now()
);

create table public.external_scores (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  instrument text not null check (length(instrument) between 2 and 80),
  score numeric(6, 2) not null,
  year smallint not null check (year between 1980 and 2100),
  created_at timestamptz not null default now()
);
create index external_scores_user on public.external_scores (user_id);

create table public.item_reviews (
  id bigint generated always as identity primary key,
  item_id text not null references public.items (id),
  status public.item_status not null,
  reason text not null check (length(reason) >= 10),
  reviewer uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index item_reviews_item on public.item_reviews (item_id);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid references auth.users (id) on delete set null,
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Tudo fechado: RLS ligada, nenhuma política e nenhum privilégio para os papéis da API.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;
revoke all on all sequences in schema public from public, anon, authenticated, service_role;
alter default privileges in schema public revoke all on tables from public, anon, authenticated, service_role;
alter default privileges in schema public revoke all on sequences from public, anon, authenticated, service_role;
alter default privileges in schema public revoke all on functions from public, anon, authenticated, service_role;
