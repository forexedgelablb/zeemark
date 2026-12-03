-- The staff API is implemented by the authenticated Edge Function.
-- Remove the temporary RPC so no SECURITY DEFINER function remains in public.
DROP FUNCTION IF EXISTS public.get_staff_product_costs(text);
