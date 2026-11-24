-- Read-only checks before adopting the original Hibernate-created users table.
DO $$
BEGIN
    IF to_regclass('public.flyway_schema_history') IS NOT NULL THEN
        RAISE EXCEPTION 'This database already has Flyway history; start normally instead.';
    END IF;
    IF (SELECT count(*) FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE') <> 1
        OR to_regclass('public.users') IS NULL THEN
        RAISE EXCEPTION 'Expected only the original users table in public; inspect the schema first.';
    END IF;
    IF (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users') <> 4
        OR (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users'
            AND is_nullable = 'NO' AND (
                (column_name = 'id' AND data_type = 'bigint' AND is_identity = 'YES')
                OR (column_name IN ('name', 'email', 'password') AND data_type = 'character varying'
                    AND character_maximum_length = 255))) <> 4 THEN
        RAISE EXCEPTION 'Users columns differ from the expected legacy schema.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.users'::regclass
        AND contype = 'p' AND pg_get_constraintdef(oid) = 'PRIMARY KEY (id)') THEN
        RAISE EXCEPTION 'Expected a primary key on users.id.';
    END IF;
    IF EXISTS (SELECT 1 FROM users WHERE email <> trim(email))
        OR EXISTS (SELECT lower(email) FROM users GROUP BY lower(email) HAVING count(*) > 1) THEN
        RAISE EXCEPTION 'Email whitespace or case duplicates need review before migration.';
    END IF;
END $$;
SELECT 'Legacy schema verified; existing users will be preserved.' AS result;
