-- Safe, standalone schema setup for this application's Supabase project.
-- This script does not drop objects or delete existing data.
-- Review/backup the live project before running; CREATE TABLE IF NOT EXISTS
-- does not repair columns on an already-existing table.
-- The browser talks only to the Express API. Never put the service-role key in frontend files.

create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  email text not null,
  password text not null,
  role text not null check (role in ('student', 'ceo', 'hr', 'institute', 'admin')),
  phone text,
  location text,
  bio text check (bio is null or char_length(bio) <= 1000),
  skills text[] not null default '{}',
  education jsonb not null default '[]'::jsonb,
  resume jsonb,
  company uuid,
  institute uuid,
  permissions jsonb not null default '{"canPostJobs":true,"canManageApplicants":true}'::jsonb,
  "isBlocked" boolean not null default false,
  "mustChangePassword" boolean not null default false,
  "resetTokenHash" text,
  "resetTokenExpires" timestamptz,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
do $$
begin
  if exists (
    select 1
    from public.users
    group by lower(email)
    having count(*) > 1
  ) then
    raise exception 'Duplicate case-insensitive user emails exist; reconcile them before creating users_email_lower_uq';
  end if;
  if exists (
    select regexp_replace(phone, '[^0-9]', '', 'g')
    from public.users
    where phone is not null and regexp_replace(phone, '[^0-9]', '', 'g') <> ''
    group by regexp_replace(phone, '[^0-9]', '', 'g')
    having count(*) > 1
  ) then
    raise exception 'Duplicate normalized user phone numbers exist; reconcile them before creating users_phone_digits_uq';
  end if;
end $$;
create unique index if not exists users_email_lower_uq on public.users (lower(email));
create unique index if not exists users_phone_digits_uq
  on public.users ( (regexp_replace(phone, '[^0-9]', '', 'g')) )
  where phone is not null and regexp_replace(phone, '[^0-9]', '', 'g') <> '';
create index if not exists users_role_idx on public.users (role);
create index if not exists users_location_idx on public.users (location);
create index if not exists users_skills_idx on public.users using gin (skills);
create index if not exists users_company_idx on public.users (company);
create index if not exists users_institute_idx on public.users (institute);
create index if not exists users_reset_token_idx on public.users ("resetTokenHash") where "resetTokenHash" is not null;

create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner uuid not null unique references public.users(id) on delete cascade,
  description text check (description is null or char_length(description) <= 3000),
  industry text,
  address text,
  location text,
  website text,
  "contactEmail" text,
  "contactPhone" text,
  logo text,
  verification text not null default 'pending' check (verification in ('pending', 'verified', 'rejected')),
  "verificationNote" text,
  "isBlocked" boolean not null default false,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index if not exists companies_name_idx on public.companies (name);
create index if not exists companies_industry_idx on public.companies (industry);
create index if not exists companies_location_idx on public.companies (location);
create index if not exists companies_visibility_idx on public.companies (verification, "isBlocked");

create table if not exists public.training_institutes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner uuid not null unique references public.users(id) on delete cascade,
  description text check (description is null or char_length(description) <= 3000),
  address text,
  location text,
  website text,
  "contactEmail" text,
  "contactPhone" text,
  logo text,
  accreditation text,
  verification text not null default 'pending' check (verification in ('pending', 'verified', 'rejected')),
  "verificationNote" text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index if not exists institutes_name_idx on public.training_institutes (name);
create index if not exists institutes_location_idx on public.training_institutes (location);
create index if not exists institutes_verification_idx on public.training_institutes (verification);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'users_company_fk' and conrelid = 'public.users'::regclass) then
    alter table public.users add constraint users_company_fk foreign key (company) references public.companies(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'users_institute_fk' and conrelid = 'public.users'::regclass) then
    alter table public.users add constraint users_institute_fk foreign key (institute) references public.training_institutes(id) on delete set null;
  end if;
end $$;

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null default 'job' check (type in ('job', 'industry', 'training')),
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  unique (name, type)
);
create index if not exists categories_name_idx on public.categories (name);
create index if not exists categories_type_idx on public.categories (type);

create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  company uuid not null references public.companies(id) on delete cascade,
  "postedBy" uuid references public.users(id) on delete set null,
  description text not null check (char_length(description) <= 6000),
  category text,
  skills text[] not null default '{}',
  qualification text,
  experience numeric not null default 0 check (experience >= 0),
  "jobType" text not null default 'full-time' check ("jobType" in ('full-time', 'part-time', 'contract', 'remote', 'apprenticeship')),
  "salaryMin" numeric not null default 0 check ("salaryMin" >= 0),
  "salaryMax" numeric not null default 0 check ("salaryMax" >= 0),
  vacancies integer not null default 1 check (vacancies >= 1),
  location text not null,
  deadline timestamptz not null,
  "contactDetails" text,
  "applicationInstructions" text,
  eligibility text,
  status text not null default 'active' check (status in ('active', 'closed', 'draft')),
  approval text not null default 'pending' check (approval in ('pending', 'approved', 'rejected')),
  featured boolean not null default false,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  constraint jobs_id_company_uq unique (id, company)
);
create index if not exists jobs_company_idx on public.jobs (company);
create index if not exists jobs_status_approval_deadline_idx on public.jobs (status, approval, deadline);
create index if not exists jobs_category_idx on public.jobs (category);
create index if not exists jobs_location_idx on public.jobs (location);
create index if not exists jobs_type_idx on public.jobs ("jobType");
create index if not exists jobs_skills_idx on public.jobs using gin (skills);
create index if not exists jobs_search_idx on public.jobs using gin (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(description, '')));

create table if not exists public.internships (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  company uuid not null references public.companies(id) on delete cascade,
  "postedBy" uuid references public.users(id) on delete set null,
  description text not null check (char_length(description) <= 6000),
  category text,
  skills text[] not null default '{}',
  "durationMonths" integer not null check ("durationMonths" >= 1),
  stipend numeric not null default 0 check (stipend >= 0),
  eligibility text,
  positions integer not null default 1 check (positions >= 1),
  location text not null,
  deadline timestamptz not null,
  status text not null default 'active' check (status in ('active', 'closed', 'draft')),
  approval text not null default 'pending' check (approval in ('pending', 'approved', 'rejected')),
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  constraint internships_id_company_uq unique (id, company)
);
create index if not exists internships_company_idx on public.internships (company);
create index if not exists internships_status_approval_deadline_idx on public.internships (status, approval, deadline);
create index if not exists internships_location_idx on public.internships (location);
create index if not exists internships_skills_idx on public.internships using gin (skills);
create index if not exists internships_search_idx on public.internships using gin (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(description, '')));

create table if not exists public.training_programs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  "providerType" text not null check ("providerType" in ('company', 'institute')),
  company uuid references public.companies(id) on delete cascade,
  institute uuid references public.training_institutes(id) on delete cascade,
  "postedBy" uuid references public.users(id) on delete set null,
  description text not null check (char_length(description) <= 6000),
  "programType" text not null default 'skill-development' check ("programType" in ('vocational', 'skill-development', 'technical')),
  category text,
  skills text[] not null default '{}',
  eligibility text,
  "durationWeeks" integer not null check ("durationWeeks" >= 1),
  fee numeric not null default 0 check (fee >= 0),
  seats integer not null default 30 check (seats >= 1),
  location text,
  "registrationDeadline" timestamptz not null,
  "startDate" timestamptz,
  status text not null default 'active' check (status in ('active', 'closed', 'draft')),
  approval text not null default 'pending' check (approval in ('pending', 'approved', 'rejected')),
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  constraint training_program_provider_fk check (
    ("providerType" = 'company' and company is not null and institute is null) or
    ("providerType" = 'institute' and institute is not null and company is null)
  )
);
create index if not exists training_programs_company_idx on public.training_programs (company);
create index if not exists training_programs_institute_idx on public.training_programs (institute);
create index if not exists training_programs_status_approval_deadline_idx on public.training_programs (status, approval, "registrationDeadline");
create index if not exists training_programs_skills_idx on public.training_programs using gin (skills);
create index if not exists training_programs_search_idx on public.training_programs using gin (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(description, '')));

create table if not exists public.campus_drives (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  company uuid not null references public.companies(id) on delete cascade,
  "postedBy" uuid references public.users(id) on delete set null,
  "collegeName" text not null,
  description text,
  eligibility text,
  positions text,
  package text,
  "driveDate" timestamptz not null,
  venue text,
  location text,
  status text not null default 'active' check (status in ('active', 'closed')),
  approval text not null default 'pending' check (approval in ('pending', 'approved', 'rejected')),
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index if not exists campus_drives_company_idx on public.campus_drives (company);
create index if not exists campus_drives_status_approval_idx on public.campus_drives (status, approval, "driveDate");

create table if not exists public.job_applications (
  id uuid primary key default gen_random_uuid(),
  job uuid not null,
  company uuid not null references public.companies(id) on delete cascade,
  applicant uuid not null references public.users(id) on delete cascade,
  "coverLetter" text check ("coverLetter" is null or char_length("coverLetter") <= 3000),
  status text not null default 'applied' check (status in ('applied', 'shortlisted', 'interview', 'selected', 'rejected')),
  "statusNote" text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  unique (job, applicant),
  constraint job_applications_job_company_fk
    foreign key (job, company) references public.jobs(id, company) on delete cascade
);
create index if not exists job_applications_company_idx on public.job_applications (company);
create index if not exists job_applications_applicant_idx on public.job_applications (applicant, "createdAt" desc);
create index if not exists job_applications_status_idx on public.job_applications (status);

create table if not exists public.internship_applications (
  id uuid primary key default gen_random_uuid(),
  internship uuid not null,
  company uuid not null references public.companies(id) on delete cascade,
  applicant uuid not null references public.users(id) on delete cascade,
  "coverLetter" text check ("coverLetter" is null or char_length("coverLetter") <= 3000),
  status text not null default 'applied' check (status in ('applied', 'shortlisted', 'interview', 'selected', 'rejected')),
  "statusNote" text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  unique (internship, applicant),
  constraint internship_applications_internship_company_fk
    foreign key (internship, company) references public.internships(id, company) on delete cascade
);

-- Repair these application/company relationships on existing compatible schemas too.
-- Abort rather than deleting or silently reassigning inconsistent application rows.
do $$
begin
  if exists (
    select 1
    from public.job_applications a
    left join public.jobs j on j.id = a.job and j.company = a.company
    where j.id is null
  ) then
    raise exception 'job_applications contains a job/company mismatch; reconcile those rows before applying the composite foreign key';
  end if;
  if exists (
    select 1
    from public.internship_applications a
    left join public.internships i on i.id = a.internship and i.company = a.company
    where i.id is null
  ) then
    raise exception 'internship_applications contains an internship/company mismatch; reconcile those rows before applying the composite foreign key';
  end if;

  if not exists (select 1 from pg_constraint where conname = 'jobs_id_company_uq' and conrelid = 'public.jobs'::regclass) then
    alter table public.jobs add constraint jobs_id_company_uq unique (id, company);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'internships_id_company_uq' and conrelid = 'public.internships'::regclass) then
    alter table public.internships add constraint internships_id_company_uq unique (id, company);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'job_applications_job_company_fk' and conrelid = 'public.job_applications'::regclass) then
    alter table public.job_applications add constraint job_applications_job_company_fk
      foreign key (job, company) references public.jobs(id, company) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'internship_applications_internship_company_fk' and conrelid = 'public.internship_applications'::regclass) then
    alter table public.internship_applications add constraint internship_applications_internship_company_fk
      foreign key (internship, company) references public.internships(id, company) on delete cascade;
  end if;
end $$;
create index if not exists internship_applications_company_idx on public.internship_applications (company);
create index if not exists internship_applications_applicant_idx on public.internship_applications (applicant, "createdAt" desc);
create index if not exists internship_applications_status_idx on public.internship_applications (status);

create table if not exists public.training_registrations (
  id uuid primary key default gen_random_uuid(),
  program uuid not null references public.training_programs(id) on delete cascade,
  student uuid not null references public.users(id) on delete cascade,
  status text not null default 'registered' check (status in ('registered', 'confirmed', 'rejected', 'completed')),
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  unique (program, student)
);
create index if not exists training_registrations_student_idx on public.training_registrations (student);

create table if not exists public.interviews (
  id uuid primary key default gen_random_uuid(),
  company uuid not null references public.companies(id) on delete cascade,
  candidate uuid not null references public.users(id) on delete cascade,
  "applicationType" text not null check ("applicationType" in ('job', 'internship')),
  application uuid not null,
  title text,
  "scheduledAt" timestamptz not null,
  mode text not null default 'in-person' check (mode in ('in-person', 'phone', 'video')),
  location text,
  notes text,
  "scheduledBy" uuid references public.users(id) on delete set null,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index if not exists interviews_company_idx on public.interviews (company);
create index if not exists interviews_candidate_idx on public.interviews (candidate, "scheduledAt" desc);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  "user" uuid not null references public.users(id) on delete cascade,
  title text not null,
  message text not null,
  type text not null default 'info' check (type in ('info', 'application', 'interview', 'verification', 'training')),
  read boolean not null default false,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index if not exists notifications_user_created_idx on public.notifications ("user", "createdAt" desc);
create index if not exists notifications_unread_idx on public.notifications ("user", read) where read = false;

create table if not exists public.saved_jobs (
  id uuid primary key default gen_random_uuid(),
  "user" uuid not null references public.users(id) on delete cascade,
  job uuid not null references public.jobs(id) on delete cascade,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  unique ("user", job)
);
create index if not exists saved_jobs_user_idx on public.saved_jobs ("user", "createdAt" desc);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('job', 'company', 'user', 'internship', 'training', 'contact')),
  target uuid,
  reporter uuid references public.users(id) on delete set null,
  name text,
  email text,
  subject text,
  reason text not null check (char_length(reason) <= 2000),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  "adminNote" text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index if not exists reports_status_created_idx on public.reports (status, "createdAt" desc);

create table if not exists public.settings (
  key text primary key,
  value jsonb,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

-- Only the Express backend should access the tables. The server-side service-role key bypasses RLS.
do $$
declare t text;
begin
  foreach t in array array['users','companies','training_institutes','categories','jobs','internships',
    'training_programs','campus_drives','job_applications','internship_applications','training_registrations',
    'interviews','notifications','saved_jobs','reports','settings']
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
