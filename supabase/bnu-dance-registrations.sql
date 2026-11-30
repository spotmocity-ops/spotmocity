create table if not exists public.bnu_dance_registrations (
    id uuid primary key default gen_random_uuid(),
    reference_number text not null unique,
    course_id smallint not null check (course_id between 1 and 5),
    chinese_name text not null,
    english_name text not null,
    nationality text not null,
    gender text not null check (gender in ('男', '女')),
    birth_date_ciphertext text not null,
    birth_date_iv text not null,
    identity_number_ciphertext text not null,
    identity_number_iv text not null,
    phone text,
    wechat_id text,
    dance_school text,
    emergency_name text,
    emergency_phone text,
    certificate_number text,
    registration_status text not null default 'pending'
        constraint bnu_dance_registration_status_check
        check (registration_status in ('pending', 'enrolled', 'completed', 'excluded')),
    completed_at timestamptz,
    privacy_consent boolean not null check (privacy_consent),
    rules_consent boolean not null check (rules_consent),
    eligibility_consent boolean not null check (eligibility_consent),
    submitted_at timestamptz not null default now(),
    constraint bnu_dance_completed_at_status_check
        check ((registration_status = 'completed') = (completed_at is not null))
);

create table if not exists public.bnu_dance_registration_course_sequences (
    course_id smallint primary key check (course_id between 1 and 5),
    last_number bigint not null check (last_number >= 0)
);

alter table public.bnu_dance_registrations
    alter column reference_number drop default;

drop function if exists public.next_bnu_dance_registration_reference();
drop sequence if exists public.bnu_dance_registration_reference_seq;

insert into public.bnu_dance_registration_course_sequences as current_sequences (course_id, last_number)
select
    course_id,
    max(substring(reference_number from '^27-[1-5]-([0-9]+)$')::bigint)
from public.bnu_dance_registrations
where reference_number ~ ('^27-' || course_id::text || '-[0-9]+$')
group by course_id
on conflict (course_id) do update
set last_number = greatest(current_sequences.last_number, excluded.last_number);

create or replace function public.next_bnu_dance_registration_reference(p_course_id smallint)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
    next_number bigint;
    number_suffix text;
begin
    insert into public.bnu_dance_registration_course_sequences as current_sequence (course_id, last_number)
    values (p_course_id, 1)
    on conflict (course_id) do update
    set last_number = current_sequence.last_number + 1
    returning last_number into next_number;

    number_suffix := case
        when next_number < 1000 then lpad(next_number::text, 3, '0')
        else next_number::text
    end;
    return '27-' || p_course_id::text || '-' || number_suffix;
end;
$$;

create or replace function public.assign_bnu_dance_registration_reference()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    new.reference_number := public.next_bnu_dance_registration_reference(new.course_id);
    return new;
end;
$$;

drop trigger if exists bnu_dance_registration_reference_trigger on public.bnu_dance_registrations;
create trigger bnu_dance_registration_reference_trigger
before insert on public.bnu_dance_registrations
for each row
execute function public.assign_bnu_dance_registration_reference();

create index if not exists bnu_dance_registrations_submitted_at_idx
    on public.bnu_dance_registrations (submitted_at desc);

alter table public.bnu_dance_registrations enable row level security;
alter table public.bnu_dance_registration_course_sequences enable row level security;
revoke all on public.bnu_dance_registrations from public, anon, authenticated;
revoke all on public.bnu_dance_registration_course_sequences from public, anon, authenticated, service_role;
revoke all on function public.next_bnu_dance_registration_reference(smallint) from public, anon, authenticated;
revoke all on function public.assign_bnu_dance_registration_reference() from public, anon, authenticated;
grant execute on function public.next_bnu_dance_registration_reference(smallint) to service_role;
grant execute on function public.assign_bnu_dance_registration_reference() to service_role;
