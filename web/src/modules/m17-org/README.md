# M17 — Circles (org chart)

Shown as **Circles** in the UI (sidebar, menus, dashboard); route `/circles`, with `/circles` redirecting.

Who does what: the community stewards (admins), the community's circles, the teams (departments) inside each circle, and who leads each one. Route: `/circles`. Public — logged-out visitors can see it too.

## Who can edit

| Who | Can edit |
|-----|----------|
| Admin | Everything |
| Circle lead | Their circles' purpose and members; add, edit and delete teams in those circles |
| Team lead | Their own team's name, description and people (including making others leads) |

Each circle has two kinds of lead. The **lead name** (`circles.leads_to_assign`) is a typed name, possibly someone not on the portal; admins edit it with `CircleLeadName` (`core/components/`), the same component Ops › Circles and Blueprint › Circles use, so all three always agree. **Account leads** come from `user_profiles.lead_circles` with role `circle_lead`, set by admins at `/admin/users` (that's what drives permissions everywhere). The chart links there for admins.

## Files

| File | Purpose |
|------|---------|
| `OrgChartClient.tsx` | Stewards node, one column per circle with leads, members and teams; save/delete |
| `UnitEditModal.tsx` | Edit a circle (purpose + members; admins also choose its seal, `circles.icon`) or a team (name, description, leads/members, titles) |
| `AddCircleMember.tsx` | "+ Add member" under a circle (Circles page, Ops › Circles), v4.35.0 |
| `JoinRequests.tsx` | Requests to join a circle, for its leads and admins: Approve / Decline (`decide_circle_join()`) |
| `MyCircles.tsx` | "My circles" on your own profile: your circles, ask to join, withdraw |
| `lib/org.ts` | `canLeadCircle`, `canEditUnit` (mirror the DB), `MEMBER_SELECT`, normalizers |
| `app/circles/page.tsx` | Loads units, members, the circle directory, and (for editors) everyone for the picker |
| `lib/guides.ts` | Roles and guides: kinds (role, responsibility, guide; an older SOP reads as a guide), front matter (`type`, `visibility`, `subcircle` (older notes: `team`), `status`, `held_by`, `role`, `time_daily`, `time_weekly`, `when`; `part_of` kept as written), a role's key from its folder (`kitchen-lead`, `kitchen-lead/stock-and-shopping`), a note's sections, templates, where a new note goes, links between notes |
| `lib/guide-access.ts` | Who reads a note (`visibility`) and who writes one: admins, the circle's leads, its subcircles' leads |
| `GuideText.tsx` | A note's markdown as React elements only: headings, lists, checklists, tables, quotes, links between notes |
| `GuideEditor.tsx` | Write or edit a note: a role (part of a lead's role or not, description, subcircle, status, held by, time a day / a week, the rest of its note), a responsibility (its role, description, time a day / a week, when, steps, done when) or a guide (one text); preview, bring in .md/.txt/.pdf, who reads it |
| `ResponsibilityList.tsx` | A role's roles and responsibilities as rows: name, what it is, the time a day / a week; a role also its holder and how many responsibilities (`roleRows`) |
| `app/circles/guide/page.tsx`, `app/circles/guide/edit/page.tsx`, `app/api/circles/guides/route.ts` | Read a note (a role: its description, holder and time, then its roles and responsibilities, then the rest; a responsibility: its role, holder, time and steps); edit or add one; save it into the second brain |

## Roles & guides

The words (LEXICON.md, Sonia 4 Dec 2026): a **role** is what one person looks after; a lead's role is split into
**roles**; a role's **responsibilities** are what it does again and again, each with its **steps** (the SOP: there's
no separate SOP note); a **guide** is for everyone who uses the circle's spaces or work; one-off work is a **task**.
The tab is **Roles & guides** (it was Manuals & guides).

A circle's roles and guides are notes in its folder of the second brain, so people and agents write them there (Obsidian,
Claude) or in the portal, and both see the same note. As agreed on 28 Nov 2026 and settled by Sonia on 4 Dec, a lead's
role is split into **roles**, like a circle has subcircles, and every role has its **responsibilities**:

- `roles/<role>/README.md` is a **role** (its description first, the overview people read; `held_by`, `time_daily` /
  `time_weekly`; then a `## Roles` list for a lead's, a `## Responsibilities` list, the first week, handing over, who
  to ask). The kitchen lead and the kitchen closer are roles like this.
- `roles/<lead>/<role>/README.md` is a role inside a lead's (`part_of: <lead>`), such as Stock and shopping. Roles go
  one level deep.
- `roles/…/<x>.md` beside a role's README is one of its **responsibilities** (what it is, `time_daily` /
  `time_weekly`, `when`, then `## Steps` and `## Done when`). Whoever holds the role holds it.

A role's key is its folder under `roles/` (`kitchen-lead`, `kitchen-lead/stock-and-shopping`), read from the path, so
a note that was moved still lands under the right role. Each note can be added and changed on its own. Older notes
still show: `roles/<role>.md` as a role, and `type: sop` as a guide. A role's `team:` reads as its `subcircle:`, and is
written as `subcircle:` the next time the role is saved.

**Guides live in the circle's `guides/` folder** (a topic is a folder inside it; an older `sops/` folder counts too, and
its README, a list of the notes beside it, is left out). The portal saves a new guide there. Every other note in the
circle's folder (plans, research, references) isn't a guide: the tab folds them into one row, **Other notes in the
circle's folder · N**, that opens to the same grouped list (Sonia, 2026-12-06: a circle without guides listed all its
strategy notes as guides).

The tab shows each role as a card: its description, then its roles (holder, time, how many responsibilities) and its
responsibilities (time), each in the order its README lists them; then the guides; then the other notes, folded. A role's page shows its
description, its holder and time (a lead's: how many roles and responsibilities), then its roles and responsibilities,
then the rest of its note; a responsibility's page shows its role, the role's holder, time a day and a week, when, and
its steps. Leads-only and circle-only notes are left out for everyone else, on the tab and on the page.

The circle's leads, its subcircles' leads and admins see **+ Role** (on its own, or inside a lead's from the lead's
card or page), **+ Responsibility**, **+ Guide** and **Edit**.
Saving (`POST /api/circles/guides`) checks the same rule on the server, refuses an edit when the note changed since it
was opened (409, with the current note), keeps front-matter keys it doesn't know, writes `updated` and `updated_by` (and,
the first time, `circle`, `source: myconet-portal` and `portal:`, the link back to the note in the portal), commits with
the person's name in the message, and logs `guide_add` / `guide_edit` in `agent_actions`. A new role inside a lead's is
also linked from the lead's README under `## Roles`, and a new responsibility from its role's under
`## Responsibilities` (a second commit, written like the links already there), so the second brain stays readable on
its own. Undo is the note's
history in the second brain (linked as "Every change"). No migration.

## Database

Migration: `supabase/migrations/20261103_m17_org_chart.sql`.

| Table | Notes |
|-------|-------|
| `org_units` | `kind` circle (one per pillar, seeded) or team; `circle`, `name`, `description`, `sort_order` |
| `org_unit_members` | `(unit_id, user_id)`, `role` lead/member, optional `title`. A circle's members are the members of its circle unit; a change queues the circle's second-brain refresh (v4.35.0) |
| `circle_join_requests` | v4.35.0: someone asks to join a circle (`pending` → `approved` / `declined`). The person sees and withdraws their own; the circle's leads and admins see them and decide through `decide_circle_join(request, approve)`, which adds the member |

Read is public. Writes go through `private.can_lead_circle(circle)` (admin or circle lead of that circle) and `private.can_edit_org_unit(unit)` (that, or a lead of the team). Teams can't be moved into a circle you don't lead.
