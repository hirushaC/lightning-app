-- The app connects as the table owner, which bypasses row level security. Enabling RLS with no
-- policies blocks every other role, so hosted Postgres APIs (for example Supabase's Data API with
-- the anon or authenticated keys) cannot read or change these tables.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['users','refresh_tokens','otp_codes','events','event_organizers','participants','clans',
    'check_ins','check_in_attempts','clan_assignments','clan_assignment_history','sheet_configs','app_settings']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon', t);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM authenticated', t);
    END IF;
  END LOOP;
END $$;
