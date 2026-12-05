/**
 * "Who sees you": the same words wherever someone first chooses whether they're shown to other members (booking a
 * stay, joining at once). The words of the levels come from the profile's eye (PR #243: "Show me to other members",
 * "Everyone who has joined, here or away", "Only people staying here while you are"), so all three places agree.
 */
import { COMMUNITY_NAME } from './instance'

/** The one line (Sonia, 28 Nov 2026) */
export const WHO_SEES_LINE = 'Your name will be visible to members on site, and you choose what else is shared from your profile.'

/** The switch, as on the profile */
export const SHOW_ME_LABEL = 'Show me to other members'

/** What the switch means, on and off */
export const SHOWN = { title: 'Shared', line: `Members see your profile: everyone who has joined ${COMMUNITY_NAME}, here or away.` }
export const PRIVATE = { title: 'Private', line: 'Only your name, and only to people staying here while you are.' }
export const SHOWN_LINE = `Shared: members see your profile, everyone who has joined ${COMMUNITY_NAME}, here or away.`
export const PRIVATE_LINE = 'Private: only your name, and only to people staying here while you are.'

/** Next to the switch: where to choose what else is shared. Edit profile, where each section has its eye with
 *  `sectionVisibility` (PR #243) */
export const CHOOSE_SHARED = { label: 'Choose what’s shared', href: '/profile/edit' }
