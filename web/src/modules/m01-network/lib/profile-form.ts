
import { COMMUNITY_NAME, HOSTING_QUESTIONS, SECTION_VISIBILITY } from '@/core/lib/instance'
import { hostingFacts, type HostingAnswers } from '@/core/lib/hosting-questions'
import { PROFILE_CHECKS, profileMissing, type ProfileCheck, type ProfileFacts } from '@/modules/m01-network/lib/profile-missing'
import { User, Heart, Brain, Star, Target, Gift, HelpCircle, MapPin } from '@/core/components/v4/lucide-compat'
import { PILL_GROUPS, groupOfPill } from '@/core/lib/skills-interests'
import { Globe } from '@/core/components/v4/lucide-compat'

export const STEPS = [
  { id: 1, title: 'Basic Info',        icon: User,       description: 'Your public identity' },
  { id: 2, title: 'Values & Purpose',  icon: Heart,      description: 'What guides you' },
  { id: 3, title: 'Personality',       icon: Brain,      description: 'Your psychological profile' },
  { id: 4, title: 'Archetypes',        icon: Star,       description: 'Spiritual & energetic patterns' },
  { id: 5, title: 'Goals & Growth',    icon: Target,     description: 'Your aspirations' },
  { id: 6, title: 'Offers',            icon: Gift,       description: 'What you provide' },
  { id: 7, title: 'Requests',          icon: HelpCircle, description: 'What you need' },
  { id: 8, title: 'Travel Plans',      icon: MapPin,     description: 'Where you\'re going' },
]

/** With the design review: seven tabs, the same as the profile and Start joining (Sonia, 25 Nov; decision #91).
 *  A community that hosts people ("hostingQuestions") adds "You and <community>" after Offers and requests (#108). */
type TabKey = 'about' | 'skills' | 'offers' | 'you' | 'personality' | 'growth' | 'travel' | 'links'

const ALL_TABS: { key: TabKey; title: string; icon: typeof User; description: string }[] = [
  { key: 'about',       title: 'About',                 icon: User,   description: 'Who you are, where you are, what you value' },
  { key: 'skills',      title: 'Skills and interests',  icon: Heart,  description: 'Your experience and what you’re curious about' },
  { key: 'offers',      title: 'Offers and requests',   icon: Gift,   description: 'What you share and what you’d like' },
  { key: 'you',         title: `You and ${COMMUNITY_NAME}`, icon: Star, description: 'For when you come to stay' },
  { key: 'personality', title: 'Personality and signs', icon: Brain,  description: 'All optional, for those who enjoy it' },
  { key: 'growth',      title: 'Growth',                icon: Target, description: 'Where you’re heading' },
  { key: 'travel',      title: 'Travel',                icon: MapPin, description: 'Where you’re going' },
  { key: 'links',       title: 'Links',                 icon: Globe,  description: 'Your website and social links' },
]

const TABS = ALL_TABS.filter(t => t.key !== 'you' || HOSTING_QUESTIONS).map((t, i) => ({ ...t, id: i + 1 }))

export type Block = 'basic' | 'links' | 'place' | 'types' | 'tags' | 'values' | 'personality' | 'archetypes' | 'growth' | 'offers' | 'requests' | 'travel' | 'hosting' | 'posted'

/** Which step each part sits on: [classic eight steps, design review's tab]. The hosting questions are review only */
const BLOCK_STEP: Record<Block, [number, TabKey]> = {
  basic: [1, 'about'], links: [1, 'links'], place: [1, 'about'], types: [1, 'about'], tags: [1, 'skills'], values: [2, 'about'],
  personality: [3, 'personality'], archetypes: [4, 'personality'], growth: [5, 'growth'], offers: [6, 'offers'], requests: [7, 'offers'], travel: [8, 'travel'],
  hosting: [0, 'you'], posted: [0, 'links'],
}

export const FIELD_BLOCK: Record<string, Block> = {
  'pe-photo': 'basic', 'pe-name': 'basic', 'pe-headline': 'basic', 'pe-city': 'place', 'pe-types': 'types', 'pe-skills': 'tags',
  'pe-values': 'values', 'pe-goals': 'growth', 'pe-growth': 'growth', 'pe-offer': 'offers', 'pe-request': 'requests', 'pe-travel': 'travel',
  'pe-brings': 'hosting', 'pe-work': 'hosting', 'pe-food': 'hosting', 'pe-experience': 'hosting', 'pe-ideas': 'hosting', 'pe-posted': 'posted',
}

export const PILL_CATEGORY = (k: string) => { const gi = groupOfPill(k); return gi >= 0 ? PILL_GROUPS[gi].offerCategory : 'Other' }

export const TAB_PARAM: Record<string, number> = Object.fromEntries(TABS.map(t => [t.key, t.id]))

export const MBTI_TYPES = [
  { code: 'INTJ', name: 'Architect' }, { code: 'INTP', name: 'Logician' },
  { code: 'ENTJ', name: 'Commander' }, { code: 'ENTP', name: 'Debater' },
  { code: 'INFJ', name: 'Advocate' },  { code: 'INFP', name: 'Mediator' },
  { code: 'ENFJ', name: 'Protagonist' },{ code: 'ENFP', name: 'Campaigner' },
  { code: 'ISTJ', name: 'Logistician' },{ code: 'ISFJ', name: 'Defender' },
  { code: 'ESTJ', name: 'Executive' }, { code: 'ESFJ', name: 'Consul' },
  { code: 'ISTP', name: 'Virtuoso' },  { code: 'ISFP', name: 'Adventurer' },
  { code: 'ESTP', name: 'Entrepreneur' },{ code: 'ESFP', name: 'Entertainer' },
]

export const ZODIAC = [
  'Aries','Taurus','Gemini','Cancer','Leo','Virgo',
  'Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces',
]

export const HUMAN_DESIGN = ['Manifestor','Generator','Manifesting Generator','Projector','Reflector']

export const OFFER_CATEGORIES = [
  'Permaculture','Construction','Healing','Education',
  'Technology','Art','Music','Food','Childcare',
  'Legal','Finance','Consulting','Other',
]

export const COMPENSATION = [
  { value: 'Free',        label: 'Free' },
  { value: 'Donation',    label: 'Donation-based' },
  { value: 'Fixed Price', label: 'Fixed Price' },
  { value: 'Hourly',      label: 'Hourly Rate' },
  { value: 'Barter',      label: 'Barter / Trade' },
  { value: 'Other',       label: 'Other' },
]

export const REQUEST_CATEGORIES = [
  'Housing','Transport','Skills','Resources',
  'Community','Mentorship','Funding','Land','Tools','Knowledge','Other',
]

type Offer = { id?: string; title: string; description: string; category: string; compensation_model: string; price: string }

type Request = { id?: string; request_text: string; category: string; urgency: string }

type TravelPlan = { location: string; startDate: string; endDate: string; notes: string }

export interface FormData {
  // Step 1 – Basic
  first_name: string; last_name: string; headline: string
  // Public card (visitors see these)
  public_bio: string; website_url: string; instagram: string; linkedin: string; twitter: string
  country: string; city: string; user_types: string[]
  skills: string[]; interests: string[]
  // Step 2 – Values
  values_principles: string; what_creating: string
  // Step 3 – Personality
  myersBriggs: string
  ocean: { openness: number; conscientiousness: number; extraversion: number; agreeableness: number; neuroticism: number }
  // Step 4 – Archetypes
  astrologySun: string; astrologyMoon: string; astrologyRising: string
  humanDesign: string; geneKey: string; mayan: string
  // Step 5 – Goals
  goals: string; fears: string; traumas: string
  /** Who sees fears and traumas (user_growth.visibility) */
  growthVisibility: GrowthVisibility
  // Step 6 – Offers
  offers: Offer[]
  // Step 7 – Requests
  requests: Request[]
  // Step 8 – Travel
  placesTraveling: TravelPlan[]
}

export type GrowthVisibility = 'anyone' | 'explorers' | 'joining' | 'full_members' | 'only_me'

export const GROWTH_VISIBILITY: { id: GrowthVisibility; label: string; description: string }[] = [
  { id: 'only_me',      label: 'Only me',                 description: 'Nobody else sees it. Useful as notes for yourself.' },
  { id: 'full_members', label: 'Full members',            description: 'Members, circle and task leads, advisors and admins.' },
  { id: 'joining',      label: 'Joining members and up',  description: 'Also people who are on their way to becoming members.' },
  { id: 'explorers',    label: 'Everyone signed up',      description: 'Anyone with an account, including explorers.' },
  { id: 'anyone',       label: 'Anyone',                  description: 'Public, including visitors who aren’t signed in.' },
]

/** "yoursite.com" → "https://yoursite.com"; the database only accepts http(s) links */
export function websiteUrl(v: string): string | null {
  const t = v.trim()
  if (!t) return null
  return /^https?:\/\//i.test(t) ? t : `https://${t}`
}

export const DEFAULT: FormData = {
  first_name: '', last_name: '', headline: '', country: '', city: '',
  public_bio: '', website_url: '', instagram: '', linkedin: '', twitter: '',
  user_types: [], skills: [], interests: [],
  values_principles: '', what_creating: '',
  myersBriggs: '',
  ocean: { openness: 50, conscientiousness: 50, extraversion: 50, agreeableness: 50, neuroticism: 50 },
  astrologySun: '', astrologyMoon: '', astrologyRising: '',
  humanDesign: '', geneKey: '', mayan: '',
  goals: '', fears: '', traumas: '', growthVisibility: 'full_members',
  offers: [], requests: [], placesTraveling: [],
}

/** The same eleven checks as the profile page and the old top bar (modules/m01-network/lib/profile-missing.ts) */
export function wizardFacts(form: FormData, avatarUrl: string | null, hosting?: HostingAnswers | null): ProfileFacts {
  return {
    hosting: hosting ? hostingFacts(hosting) : null,
    avatar: !!avatarUrl,
    firstName: !!form.first_name.trim(),
    headline: !!form.headline.trim(),
    city: !!form.city.trim(),
    types: form.user_types.length > 0,
    values: !!form.values_principles.trim(),
    skills: form.skills.length > 0,
    goals: !!form.goals.trim(),
    offers: form.offers.some(o => o.title.trim()),
    requests: form.requests.some(r => r.request_text.trim()),
    travel: form.placesTraveling.some(t => t.location.trim()),
  }
}

export function computeWizardPct(form: FormData, avatarUrl: string | null, hosting?: HostingAnswers | null): number {
  return profileMissing(wizardFacts(form, avatarUrl, hosting)).pct
}

/** Design review: where "Still to add" and ?add= send you (the eleven checks, plus who sees your growth) */
export const JUMPS: Pick<ProfileCheck, 'key' | 'step' | 'field'>[] = [...PROFILE_CHECKS, { key: 'growth' as ProfileCheck['key'], step: 5, field: 'pe-growth' }]

export const STEP_LIST = TABS

/** Each person's own eyes (SECTION_VISIBILITY, Sonia 28 Nov 2026): no wizard. The tabs are the sections, each with an
 *  eye for who sees it and its own Save; no progress bar, ticks or Previous / Save & continue */
export const EYES = SECTION_VISIBILITY

export const stepOf = (b: Block) => (TABS.find(t => t.key === BLOCK_STEP[b][1])?.id ?? 0)

/** What each section of Edit profile gets: the form and a way to change one field */
export type FormProps = { form: FormData; update: <K extends keyof FormData>(key: K, val: FormData[K]) => void }
