CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO anon, authenticated;
ALTER FUNCTION public.zeemarkt_marketplace_country() SET SCHEMA private;
REVOKE ALL ON FUNCTION private.zeemarkt_marketplace_country() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.zeemarkt_marketplace_country() TO anon, authenticated;