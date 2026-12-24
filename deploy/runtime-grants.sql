-- Run as schema owner after migrations, inside a dedicated application database.
BEGIN;
DO $grant$
DECLARE
  runtime pg_roles%ROWTYPE;
  tbl record;
BEGIN
  SELECT * INTO STRICT runtime FROM pg_roles WHERE rolname = 'saas_runtime';
  IF runtime.rolsuper OR runtime.rolcreatedb OR runtime.rolcreaterole OR runtime.rolreplication
    OR runtime.rolbypassrls OR EXISTS (SELECT 1 FROM pg_auth_members WHERE member = runtime.oid)
    OR EXISTS (SELECT 1 FROM pg_database WHERE datname = current_database() AND datdba = runtime.oid)
    OR EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'public' AND nspowner = runtime.oid)
    OR EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tableowner = runtime.rolname)
  THEN RAISE EXCEPTION 'saas_runtime must be a dedicated non-owner role without memberships';
  END IF;
  REVOKE CREATE ON SCHEMA public FROM PUBLIC, saas_runtime;
  GRANT USAGE ON SCHEMA public TO saas_runtime;
  REVOKE ALL ON ALL TABLES IN SCHEMA public FROM saas_runtime;
  FOR tbl IN SELECT tablename FROM pg_tables WHERE schemaname = 'public'
    AND tablename <> '_prisma_migrations' LOOP
    EXECUTE format('GRANT SELECT, INSERT ON public.%I TO saas_runtime',tbl.tablename);
    IF tbl.tablename <> 'audit_logs' THEN
      EXECUTE format('GRANT UPDATE, DELETE ON public.%I TO saas_runtime',tbl.tablename);
    END IF;
  END LOOP;
  GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO saas_runtime;
END
$grant$;
COMMIT;
