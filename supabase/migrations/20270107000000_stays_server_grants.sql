-- Stays: the server could not save a stay (28 Nov, found by testing the live booking link).
-- private.stays_guard() runs as whoever inserts and calls private.new_stay_ref(), which was revoked from everyone, and
-- the server's role (service_role) had no use of the private schema at all. Both granted; the private schema is not
-- exposed through the API, so nothing new is reachable from outside.
grant usage on schema private to service_role;
grant execute on function private.new_stay_ref() to service_role, authenticated;
