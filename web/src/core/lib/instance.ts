/**
 * This community's identity, from instance/config.jsonc (inlined at build time
 * by scripts/instance.mjs). Core code must never hard-code a community's name.
 */

/** Short name, e.g. "Regen Hood 0". Used for login, headers and branding. */
export const COMMUNITY_NAME = process.env.NEXT_PUBLIC_COMMUNITY_NAME || 'Our community'

/** One sentence that describes the community (instance config "description"); empty = use the Blueprint's line. */
export const COMMUNITY_DESCRIPTION = process.env.NEXT_PUBLIC_COMMUNITY_DESCRIPTION || ''

/** Which look the portal uses: 'v4' turns on the redesign (DESIGN-SYSTEM.md › v4), '' keeps the current one. */
export const DESIGN = process.env.NEXT_PUBLIC_DESIGN === 'v4' ? 'v4' : ''

/** The 22 Nov 2026 design review (instance/design/ux-review-2026-11-22.html), on top of v4: one title per screen,
 *  six text sizes, the pill families, the next step in place of the profile bar. A community turns it on with
 *  "designReview": true; Protopia tries it first. Sets data-review on <html> for app/v4-review.css. */
export const DESIGN_REVIEW = DESIGN === 'v4' && process.env.NEXT_PUBLIC_DESIGN_REVIEW === '1'

/** Joining the portal is instant: `/join` is the first onboarding (Welcome, sign up, check your email, four short
 *  screens, "You're in") and finishing it makes the person a joining member, with no application and no steward
 *  (Sonia, 28 Nov 2026; design/decisions.md #107). People choose themselves whether other members see them.
 *  A community turns it on with "joinAtOnce": true, and `community_settings.join_at_once` in its database
 *  (supabase/migrations/20270101000000_join_at_once.sql). Built on the design review's look. */
export const JOIN_AT_ONCE = DESIGN_REVIEW && process.env.NEXT_PUBLIC_JOIN_AT_ONCE === '1'

/** Member tiers (Sonia, 28 Nov 2026; Protopia first): where someone is, read from stays and room bookings. On site
 *  (a stay covers today), Extended community (joined, or stayed before), Guest (a stay coming), Explorer. Visitors,
 *  explorers and guests see two numbers (people on site now, members); members see who is on site, hidden people
 *  by name. A community turns it on with "tiers": true and `community_settings.member_tiers` in its database
 *  (supabase/migrations/20270108000000_member_tiers.sql; core/lib/tiers.ts). Built on the design review's look. */
export const MEMBER_TIERS = DESIGN_REVIEW && process.env.NEXT_PUBLIC_MEMBER_TIERS === '1'

/** The next step shows only what's really yours ("nextStepMine": true; needs the design review): a person waiting on
 *  you with their name and photo, a review of the stay you just left, your late tasks, a task due today or tomorrow, a
 *  profile under 60%; else no card, and the card is one line of title and one of detail (design/decisions.md #134).
 *  Without it the next step is as before: drafts to decide, votes, "Find a task to help on". Protopia first (Sonia,
 *  29 Nov 2026; core core/lib/menu-server.ts). */
export const NEXT_STEP_MINE = DESIGN_REVIEW && process.env.NEXT_PUBLIC_NEXT_STEP_MINE === '1'

/** The Blueprint's working name for the neighborhood, falling back to the short name. */
export function communityName(answers: Record<string, unknown> | null | undefined): string {
  const name = answers?.project_name
  return typeof name === 'string' && name.trim() ? name.trim() : COMMUNITY_NAME
}

/** Shown under the hero until the Blueprint has a Purpose answer. */
export const DEFAULT_PURPOSE = 'A regenerative neighborhood in the making: a place where people meet their core and higher needs while living in alignment with nature, and build it together. Our Blueprint is still being written.'

/** Framework credit shown on every MyCoNet community (footers, Blueprint exports). */
export const FRAMEWORK_CREDIT = 'MyCoNet · Regenerative Neighborhood Framework · Open sourced by The Regen Tribe Collective'

/** The community hosts people on site ("hostingQuestions": true; needs the design review). Edit profile then asks
 *  what brings you, daily work, experience with work exchange, ideas to start, diet and allergies, and "Keep me
 *  posted", and the completion checks point to them (core/lib/hosting-questions.ts). A stay request reads and fills
 *  the same answers. Protopia tries it first (Sonia, 28 Nov 2026). */
export const HOSTING_QUESTIONS = DESIGN_REVIEW && process.env.NEXT_PUBLIC_HOSTING_QUESTIONS === '1'

/** Each person chooses who sees each section of their profile ("sectionVisibility": true; needs the design review):
 *  an eye on every Edit profile tab, Anyone · Members · On site with me · Only me. Other people's bios are then read
 *  only through `profile_sections()` (core/lib/public-profile.ts › loadBios). The database's switch is
 *  community_settings.section_visibility (20270111000000_profile_visibility.sql). Protopia first (Sonia, 28 Nov 2026). */
export const SECTION_VISIBILITY = DESIGN_REVIEW && process.env.NEXT_PUBLIC_SECTION_VISIBILITY === '1'
