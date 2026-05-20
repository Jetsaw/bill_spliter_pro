create extension if not exists "pgcrypto";

create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  base_currency text not null default 'MYR',
  travel_currency text not null default 'VND',
  invite_code text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  avatar text,
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  paid_by_member_id uuid not null references public.members(id),
  original_currency text not null,
  base_currency text not null,
  exchange_rate_to_base numeric(18, 10) not null check (exchange_rate_to_base > 0),
  rate_source text not null,
  rate_fetched_at timestamptz not null,
  image_path text,
  input_mode text not null check (input_mode in ('receipt', 'food', 'manual', 'upload')),
  subtotal_original numeric(18, 2) not null default 0,
  charges_original numeric(18, 2) not null default 0,
  total_original numeric(18, 2) not null check (total_original >= 0),
  total_base numeric(18, 2) not null check (total_base >= 0),
  ocr_reviewed boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.expense_items (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  original_name text not null,
  english_name text not null,
  quantity numeric(12, 2) not null default 1 check (quantity >= 0),
  unit_price_original numeric(18, 2),
  total_original numeric(18, 2) not null check (total_original >= 0),
  total_base numeric(18, 2) not null check (total_base >= 0),
  source text not null check (source in ('ocr', 'food_ai', 'manual')),
  confidence numeric(5, 4),
  created_at timestamptz not null default now()
);

create table if not exists public.item_assignments (
  id uuid primary key default gen_random_uuid(),
  expense_item_id uuid not null references public.expense_items(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  share_ratio numeric(12, 8) not null check (share_ratio > 0),
  amount_original numeric(18, 2) not null check (amount_original >= 0),
  amount_base numeric(18, 2) not null check (amount_base >= 0),
  unique(expense_item_id, member_id)
);

create table if not exists public.expense_charges (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  label text not null check (label in ('tax', 'service_charge', 'discount', 'rounding', 'other')),
  description text,
  amount_original numeric(18, 2) not null,
  amount_base numeric(18, 2) not null,
  allocation_method text not null default 'proportional' check (allocation_method in ('equal', 'proportional', 'payer_only'))
);

create index if not exists idx_trips_invite_code on public.trips(invite_code);
create index if not exists idx_members_trip_id on public.members(trip_id);
create index if not exists idx_expenses_trip_id on public.expenses(trip_id);
create index if not exists idx_items_expense_id on public.expense_items(expense_id);
create index if not exists idx_assignments_item_id on public.item_assignments(expense_item_id);

alter table public.trips enable row level security;
alter table public.members enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_items enable row level security;
alter table public.item_assignments enable row level security;
alter table public.expense_charges enable row level security;

-- This app writes through Next.js Route Handlers using SUPABASE_SERVICE_ROLE_KEY.
-- Keep service role server-side only. Do not expose it to the browser.
-- Create a private storage bucket named "receipts" in Supabase Storage.
