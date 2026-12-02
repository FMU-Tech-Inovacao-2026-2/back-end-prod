-- 1. Extensions
create extension if not exists "uuid-ossp";
create extension if not exists "vector";

-- 2. Enums
create type user_role as enum ('paciente', 'profissional');
create type appointment_status as enum ('agendado', 'concluído', 'cancelado', 'ausente');
create type extração_status as enum ('pendente', 'aprovado');
create type origem_entrada as enum ('base', 'texto', 'arquivo', 'ficha');
create type categoria_alta as enum ('medicamento', 'cuidado', 'alerta', 'retorno');

-- 3. User Profiles (Maintains compatibility with auth.users)
create table public.profiles (
  id uuid references auth.users on delete cascade not null primary key,
  full_name text,
  avatar_url text,
  user_type user_role not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create table public.professionals (
  id uuid references public.profiles(id) on delete cascade not null primary key,
  specialty text,
  license_number text unique,
  bio text,
  availability jsonb default '{}'::jsonb
);

create table public.patients (
  id uuid references public.profiles(id) on delete cascade not null primary key,
  birth_date date,
  gender text,
  emergency_contact jsonb default '{}'::jsonb
);

-- 4. Clinical Summaries
create table public.paciente_fichas (
  id uuid default uuid_generate_v4() primary key,
  paciente_id uuid references public.patients(id) not null,
  numero_prontuario text unique not null,
  telefone text,
  responsavel text,
  observacoes text,
  criado_em timestamp with time zone default timezone('utc'::text, now()) not null,
  criado_por uuid references public.professionals(id),
  atualizado_em timestamp with time zone default timezone('utc'::text, now())
);

create table public.sumarios_paciente (
  id uuid default uuid_generate_v4() primary key,
  paciente_id uuid references public.patients(id) not null,
  titulo text not null,
  origem origem_entrada not null,
  nome_arquivo text,
  texto text not null,
  transcricao_ia boolean default false,
  criado_em timestamp with time zone default timezone('utc'::text, now()) not null,
  criado_por uuid references public.professionals(id)
);

-- 5. Clinical Summary Catalog
create table public.sumarios_catalogo (
  id uuid default uuid_generate_v4() primary key,
  titulo text not null,
  descricao text,
  texto text not null
);

-- 6. Assisted Discharge Workflow (Core Logic)

-- AI-generated extractions
create table public.extracoes_alta (
  id uuid default uuid_generate_v4() primary key,
  paciente_id uuid references public.patients(id) not null,
  profissional_id uuid references public.professionals(id) not null,
  origem origem_entrada not null,
  sumario_id uuid references public.sumarios_paciente(id),
  sumario_paciente_id uuid references public.sumarios_paciente(id),
  nome_arquivo text,
  transcricao_ia boolean default false,
  texto_original text not null,
  status extração_status default 'pendente' not null,
  nao_informado text[], -- Array containing entities not identified by AI
  criado_em timestamp with time zone default timezone('utc'::text, now()) not null,
  aprovado_em timestamp with time zone,
  plano_id uuid, -- Managed via circular constraint below
  
  -- AI usage metadata
  ia_modelo text,
  ia_tokens_entrada int,
  ia_tokens_saida int,
  ia_duracao_ms int,
  ia_reparos int
);

-- Extracted suggestions per extraction
create table public.sugestoes_extracao (
  id uuid default uuid_generate_v4() primary key,
  extracao_id uuid references public.extracoes_alta(id) on delete cascade not null,
  categoria categoria_alta not null,
  titulo text not null,
  descricao text not null,
  trecho_origem text not null,
  origem_verificada boolean default false
);

-- Final approved discharge plans
create table public.planos_alta (
  id uuid default uuid_generate_v4() primary key,
  paciente_id uuid references public.patients(id) not null,
  profissional_id uuid references public.professionals(id) not null,
  extracao_id uuid references public.extracoes_alta(id) not null,
  criado_em timestamp with time zone default timezone('utc'::text, now()) not null,
  
  -- Compliance and Legal Acceptance
  versao_termo text not null,
  profissional_nome text not null,
  registrado_em timestamp with time zone default timezone('utc'::text, now()) not null,
  hash_conteudo text not null, -- SHA-256 integrity hash
  declaracoes_aceitas jsonb not null -- Array containing declaration IDs
);

-- Circular constraint for extractions and plans
alter table public.extracoes_alta 
add constraint fk_plano_extracao 
foreign key (plano_id) references public.planos_alta(id);

-- 6. Audit Logs
create schema if not exists logs;

create table logs.audit_logs (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid references auth.users(id),
  action text not null,
  table_name text not null,
  record_id uuid,
  created_at timestamptz default now() not null
);

alter table logs.audit_logs enable row level security;

-- 7. Security (RLS)
alter table public.profiles enable row level security;
alter table public.professionals enable row level security;
alter table public.patients enable row level security;
alter table public.paciente_fichas enable row level security;
alter table public.sumarios_paciente enable row level security;
alter table public.extracoes_alta enable row level security;
alter table public.sugestoes_extracao enable row level security;
alter table public.planos_alta enable row level security;

-- Policy: Patients may only read their own plans
create policy "Pacientes veem seus próprios planos"
on public.planos_alta for select
using (auth.uid() = paciente_id);

-- Policy: Suggestions follow parent extraction access
create policy "Sugestoes seguem a extracao"
on public.sugestoes_extracao for select
using (
  exists (
    select 1 from public.extracoes_alta e 
    where e.id = sugestoes_extracao.extracao_id 
    and (e.paciente_id = auth.uid() OR e.profissional_id = auth.uid())
  )
);
