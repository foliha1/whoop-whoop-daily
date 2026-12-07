CREATE OR REPLACE FUNCTION public.daily_ticket_required()
 RETURNS boolean LANGUAGE sql STABLE AS $f$ SELECT true $f$;