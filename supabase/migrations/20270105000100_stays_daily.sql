-- Stays' daily jobs (/api/stays/daily, called once a morning with the STAYS_DAILY_SECRET): the one database job they run
-- is forgetting what is due (part 1's private.stays_forget: declined requests after 6 months, phone, arrival and
-- emergency contact 12 months after a stay, the booking link's request log after 30 days). The server only.

create or replace function public.stays_forget_due()
 returns jsonb language sql security definer set search_path to ''
as $$ select private.stays_forget() $$;
revoke all on function public.stays_forget_due() from public, anon, authenticated;
grant execute on function public.stays_forget_due() to service_role;
