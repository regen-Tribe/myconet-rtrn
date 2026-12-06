# M05 — Join

The community onboarding flow. Guides an `explorer` to become a joining member; admins and circle leads review
applications on `/admin/applications` (`JoinAdminClient.tsx`). Communities with `"joinAtOnce"` get the six-screen
first onboarding instead (`JoinNowPage.tsx`, decision #107).

## The flow

`page.tsx` renders **`JoinReview.tsx`** as **one focused flow** (decision #87): `AppShell`
wraps `/join` in `core/components/shell/FocusShell.tsx` (the community's mark and "Continue later", no menu, tab bar
or assistant). Heading "Start joining", the track of two steps **Get to know us · About you** (#93)
(`JoinPathView.tsx`), then one step per card with Back and Continue. Step 1 lists the values and signs them with
"I share these values" (About's values chapter can still sign them, `m04-blueprint/SignValues.tsx`); step 2 is
About you in three short screens (#90, `?step=profile&part=2`): about you and what best describes you; the
areas you have experience with and are curious about (`PillPicker`, #89, #105; skills only, offers are added in Edit profile); what you'd like to receive and your values
as names. Each screen saves on Continue and can be skipped; the last ends with Send application (and the Blueprint's own questions, if any) and says next to Send why it waits. About opens in a new tab. "What joining
opens" (explorer, joining member, member) is folded under the flow. The steps come from `core/lib/join-path.ts`, which the menu's
next step (`core/lib/menu-server.ts`) and My dashboard read too, so all three say the same thing. `?step=values |
profile | application` opens a step. Styles: `join-review.css`. Who answers applications is `JOIN_REVIEWER` ("a steward") in `join-path.ts` (LEXICON.md › Joining).

The old multi-view page (`JoinClient.tsx`: guest journey, role roadmap, buddy step) was removed with the old look (6 Dec 2026).

## Routes

| Route | File |
|-------|------|
| `/join` | `app/join/page.tsx` → `JoinReview` (or `JoinNowPage` with `"joinAtOnce"`) |
| `/admin/applications` | `app/admin/applications/page.tsx` → `JoinAdminClient` |

## Files

| File | Purpose |
|------|---------|
| `JoinReview.tsx` | The join flow: values, About you, application |
| `JoinPathView.tsx` | The track of steps on top |
| `JoinNowPage.tsx`, `JoinNow.tsx`, `join-now-screens.ts` | Joining at once (decision #107) |
| `JoinAdminClient.tsx` | Review panel — list of applications with accept/reject/notes |
| `applications-server.ts` | Loads applications and the Blueprint's questions |

**Where the content comes from:** the application questions are the Blueprint's `join_application_questions` answer and the values are the `community_values` table, both edited in **Blueprint › Step 1.4 First Agreements**. The steps are the same with or without them; when either is missing, the step says so and links to `/blueprint?step=s1.4`. Answers are saved as `q0…qN`, `_questions` (the wording shown) and `extra`.

## Database tables

| Table | Access |
|-------|--------|
| `applications` | Read/write — user's application (status, answers) |
| `community_values` | Read — values list for the signing step |
| `value_signatures` | Read/write — which values a user has signed |
| `user_profiles` | Read — role check; Write — role promotion on acceptance |

## Application flow

```
Guest visits /join
        ↓
Creates an account → returns as explorer
        ↓
Get to know us: signs the community values (value_signatures)
        ↓
About you: three short screens, the last sends the application (applications, status = 'pending')
        ↓
Admin reviews in JoinAdminClient
        ↓
Accept → role = 'joining'    |    Reject → status = 'rejected'
```

When an admin accepts, the user's `role` in `user_profiles` is updated from `explorer` to `joining`. The `community_joiner` achievement badge is awarded automatically in `modules/home/HomePage.tsx` the next time the user visits `/home`.

## How to work on this module

```bash
cd web && npm run dev
# As explorer: http://localhost:3000/join — the steps
# As admin:    http://localhost:3000/admin/applications — JoinAdminClient
```

Application questions are driven by the community blueprint (`blueprints.answers.join_application_questions`), so they're configurable without code changes.
