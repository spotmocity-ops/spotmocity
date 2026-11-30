create schema if not exists extensions;
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

do $$
begin
    if not exists (
        select 1
        from vault.decrypted_secrets
        where name = 'bnu-dance-registration-api-url'
          and decrypted_secret is not null
          and decrypted_secret <> ''
    ) then
        raise exception 'Vault secret bnu-dance-registration-api-url is missing';
    end if;

    if not exists (
        select 1
        from vault.decrypted_secrets
        where name = 'bnu-dance-registration-cron-secret'
          and decrypted_secret is not null
          and decrypted_secret <> ''
    ) then
        raise exception 'Vault secret bnu-dance-registration-cron-secret is missing';
    end if;
end;
$$;

do $$
declare
    existing_job record;
begin
    for existing_job in
        select jobid
        from cron.job
        where jobname = 'bnu-dance-registration-retention'
    loop
        perform cron.unschedule(existing_job.jobid);
    end loop;
end;
$$;

select cron.schedule(
    'bnu-dance-registration-retention',
    '0 * * * *',
    $job$
    select net.http_post(
        url := (
            select decrypted_secret
            from vault.decrypted_secrets
            where name = 'bnu-dance-registration-api-url'
        ),
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'x-cron-secret', (
                select decrypted_secret
                from vault.decrypted_secrets
                where name = 'bnu-dance-registration-cron-secret'
            )
        ),
        body := '{"action":"purge-bnu-dance"}'::jsonb,
        timeout_milliseconds := 120000
    );
    $job$
);
