alter table public.bnu_dance_registrations
    drop constraint if exists bnu_dance_registrations_registration_status_check;

alter table public.bnu_dance_registrations
    drop constraint if exists bnu_dance_registration_status_check;

alter table public.bnu_dance_registrations
    add constraint bnu_dance_registration_status_check
    check (registration_status in ('pending', 'enrolled', 'completed', 'excluded'));
