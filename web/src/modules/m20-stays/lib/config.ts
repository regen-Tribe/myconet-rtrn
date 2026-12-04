/**
 * The community's stay settings, from instance/config.jsonc › "stays" (the same key as the prices; scripts/instance.mjs
 * passes the public part as NEXT_PUBLIC_STAY_REQUESTS, only when "stays.requests" is true). Empty = the Stays module
 * is off: its pages answer 404 and nothing in the menu mentions it.
 *
 * What the database needs to decide lives there instead: the reference prefix and the general managers
 * (public.stay_settings) and the hospitality lead (a lead of a circle with the "hosting" duty).
 */

import { wiseBase } from './wise-link'

export interface StayDetail { label: string; value: string }

export interface StaySettings {
  /** A Google Meet booking page, for when there's more to talk about */
  meetLink: string
  /** The deposit: `max`, or `percent` of the total, whichever is less */
  deposit: { max: number; percent: number }
  /** Days a confirmed stay holds its room for Finish booking */
  holdDays: number
  /** Wise. `payMe`: the community's own Wise link or Wisetag ("yourname"): each payment gets it with its amount, currency
   *  and reference filled in (lib/wise-link.ts), unless an admin pasted a Wise link for the stay. `details`: the account
   *  details, each with a copy button, shown only when there's no link at all */
  wise: { details: StayDetail[]; payMe: string }
  /** Cloudflare Turnstile site key for the public booking link; empty = the public link stays closed */
  turnstileSiteKey: string
  /** What a guest agrees to before paying: the community's values (from the Blueprint), the Community Agreements and
   *  the stay agreement. `note` and `stayNote` are paths in the second brain (knowledge.repo), read live
   *  (lib/agreements.ts) and versioned by their front matter; without them, `url` is linked and `version` kept */
  agreements: { version: string; url: string; title: string; note: string; stayNote: string }
  /** Work-trade. From `fromHours` hours a week the hours pay for a dorm bed and the person pays `perDay` for food (0 =
   *  off). Under that, every full `everyHours` hours a week take `offPerMonth` off the price, pro rata by nights (0 = off) */
  food: { perDay: number; fromHours: number; everyHours: number; offPerMonth: number }
  /** The name of the button that puts People's grid in the team's own sheet's column order ("Sheet order" when empty) */
  sheetName: string
  /** Where a guest leaves a review (Google, a volunteering site…): the menu's next step asks for one in the two weeks after a
   *  stay ends. Empty = never asked */
  reviewUrl: string
}

function read(): StaySettings | null {
  const raw = process.env.NEXT_PUBLIC_STAY_REQUESTS
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as Partial<StaySettings>
    const max = Number(v.deposit?.max), percent = Number(v.deposit?.percent)
    return {
      meetLink: typeof v.meetLink === 'string' ? v.meetLink : '',
      deposit: { max: max >= 0 ? max : 500, percent: percent >= 0 && percent <= 100 ? percent : 50 },
      holdDays: Number(v.holdDays) >= 1 ? Math.round(Number(v.holdDays)) : 3,
      wise: {
        details: Array.isArray(v.wise?.details) ? v.wise.details.filter(d => d && typeof d.label === 'string').map(d => ({ label: d.label, value: String(d.value ?? '') })) : [],
        payMe: typeof v.wise?.payMe === 'string' ? v.wise.payMe.trim() : '',
      },
      turnstileSiteKey: typeof v.turnstileSiteKey === 'string' ? v.turnstileSiteKey : '',
      agreements: {
        version: typeof v.agreements?.version === 'string' && v.agreements.version.trim() ? v.agreements.version.trim().slice(0, 40) : 'draft',
        url: typeof v.agreements?.url === 'string' ? v.agreements.url : '',
        title: typeof v.agreements?.title === 'string' && v.agreements.title ? v.agreements.title : 'Community Agreements',
        note: typeof v.agreements?.note === 'string' ? v.agreements.note.trim() : '',
        stayNote: typeof v.agreements?.stayNote === 'string' ? v.agreements.stayNote.trim() : '',
      },
      food: {
        perDay: Number(v.food?.perDay) > 0 ? Number(v.food?.perDay) : 0,
        fromHours: Number(v.food?.fromHours) > 0 ? Number(v.food?.fromHours) : 20,
        everyHours: Number(v.food?.everyHours) > 0 ? Math.round(Number(v.food?.everyHours)) : 0,
        offPerMonth: Number(v.food?.offPerMonth) > 0 ? Number(v.food?.offPerMonth) : 0,
      },
      sheetName: typeof v.sheetName === 'string' ? v.sheetName.trim().slice(0, 40) : '',
      reviewUrl: typeof v.reviewUrl === 'string' && /^https:\/\//.test(v.reviewUrl) ? v.reviewUrl : '',
    }
  } catch {
    return null
  }
}

export const STAY_SETTINGS: StaySettings | null = read()

/** The Stays module is on for this community */
export const STAYS_ON = STAY_SETTINGS !== null

/** Payment details are set up when at least one line has a value */
export const paymentReady = (s: StaySettings | null = STAY_SETTINGS) => !!s && s.wise.details.some(d => d.value.trim())

/** The community's own Wise link, to fill in per payment (lib/wise-link.ts); '' when not set or not a Wise link */
export const wisePayMe = (s: StaySettings | null = STAY_SETTINGS) => (s ? wiseBase(s.wise.payMe) : '')
