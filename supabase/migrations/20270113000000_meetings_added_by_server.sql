-- Meetings come in only through the server (core): the upload and transcript routes (joining members and above,
-- the same people who see Meetings) and the Fireflies webhooks. People could also insert a row themselves
-- (any signed-in account, explorers too, with any fields: status 'done', a circle, a made-up transcript); the
-- sweep then ran the agent on it with the service role, drafting tasks, writing the second-brain note and
-- emailing the leads. Nothing in the app inserted that way, so the rule goes.
drop policy if exists meeting_transcripts_insert on public.meeting_transcripts;
