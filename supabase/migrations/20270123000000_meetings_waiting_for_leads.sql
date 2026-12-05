-- A meeting waiting for a lead (needs_review: the assistant hasn't placed it in a circle yet, or couldn't tell
-- whether it's this community's meeting) is seen by the leads who decide it (circle leads, project leads, admins, as
-- canManage on the meeting page) and by the person who added it. Everyone else who reads Meetings sees it once it's
-- placed. On top of the existing "joining and above" and circle-only rules.
drop policy if exists meeting_transcripts_waiting_for_leads on public.meeting_transcripts;
create policy meeting_transcripts_waiting_for_leads on public.meeting_transcripts
  as restrictive for select to authenticated
  using (
    needs_review = false
    or created_by = (select auth.uid())
    or coalesce((select private.my_role()) in ('circle_lead', 'project_lead', 'admin'), false)
  );
