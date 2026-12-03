'use client'

/**
 * WhatsApp as two fields (Sonia, 28 Nov: "country code, then number"): the country's code, Costa Rica first, then the
 * number. Saved as one string, "+50688887777", so everything that reads the stay's phone keeps working. A number typed
 * with its own "+" (or "00") wins over the list, so a country that isn't listed still works.
 */
import { useState } from 'react'
import { ComboBox, type ComboOption } from '@/core/components/v4/ComboBox'
import './phone-field.css'

/** Name, calling code (digits only), ISO code (for the flag). The common ones first, then A to Z */
const FIRST: [string, string, string][] = [
  ['Costa Rica', '506', 'CR'], ['United States / Canada', '1', 'US'], ['Mexico', '52', 'MX'], ['Panama', '507', 'PA'], ['Nicaragua', '505', 'NI'],
  ['Germany', '49', 'DE'], ['United Kingdom', '44', 'GB'], ['France', '33', 'FR'], ['Spain', '34', 'ES'], ['Netherlands', '31', 'NL'], ['Israel', '972', 'IL'],
]
const REST: [string, string, string][] = [
  ['Argentina', '54', 'AR'], ['Australia', '61', 'AU'], ['Austria', '43', 'AT'], ['Belgium', '32', 'BE'], ['Belize', '501', 'BZ'], ['Bolivia', '591', 'BO'],
  ['Brazil', '55', 'BR'], ['Bulgaria', '359', 'BG'], ['Chile', '56', 'CL'], ['China', '86', 'CN'], ['Colombia', '57', 'CO'], ['Croatia', '385', 'HR'],
  ['Cuba', '53', 'CU'], ['Czechia', '420', 'CZ'], ['Denmark', '45', 'DK'], ['Dominican Republic', '1', 'DO'], ['Ecuador', '593', 'EC'], ['Egypt', '20', 'EG'],
  ['El Salvador', '503', 'SV'], ['Estonia', '372', 'EE'], ['Finland', '358', 'FI'], ['Greece', '30', 'GR'], ['Guatemala', '502', 'GT'], ['Honduras', '504', 'HN'],
  ['Hungary', '36', 'HU'], ['Iceland', '354', 'IS'], ['India', '91', 'IN'], ['Indonesia', '62', 'ID'], ['Ireland', '353', 'IE'], ['Italy', '39', 'IT'],
  ['Japan', '81', 'JP'], ['Kenya', '254', 'KE'], ['Latvia', '371', 'LV'], ['Lithuania', '370', 'LT'], ['Luxembourg', '352', 'LU'], ['Malaysia', '60', 'MY'],
  ['Morocco', '212', 'MA'], ['New Zealand', '64', 'NZ'], ['Nigeria', '234', 'NG'], ['Norway', '47', 'NO'], ['Paraguay', '595', 'PY'], ['Peru', '51', 'PE'],
  ['Philippines', '63', 'PH'], ['Poland', '48', 'PL'], ['Portugal', '351', 'PT'], ['Puerto Rico', '1', 'PR'], ['Romania', '40', 'RO'], ['Russia', '7', 'RU'],
  ['Serbia', '381', 'RS'], ['Singapore', '65', 'SG'], ['Slovakia', '421', 'SK'], ['Slovenia', '386', 'SI'], ['South Africa', '27', 'ZA'],
  ['South Korea', '82', 'KR'], ['Sweden', '46', 'SE'], ['Switzerland', '41', 'CH'], ['Taiwan', '886', 'TW'], ['Thailand', '66', 'TH'], ['Turkey', '90', 'TR'],
  ['Ukraine', '380', 'UA'], ['United Arab Emirates', '971', 'AE'], ['Uruguay', '598', 'UY'], ['Venezuela', '58', 'VE'], ['Vietnam', '84', 'VN'],
]
const ALL = [...FIRST, ...REST]
const CODES = [...new Set(ALL.map(([, c]) => c))].sort((a, b) => b.length - a.length)
const DEFAULT = '506'

/** "+50688887777" → ["506", "88887777"]; the longest listed code that fits, or the default with the whole number */
export function splitPhone(v: string): [string, string] {
  const d = v.replace(/[^\d+]/g, '')
  if (!d.startsWith('+')) return [DEFAULT, d]
  const digits = d.slice(1)
  const code = CODES.find(c => digits.startsWith(c))
  return code ? [code, digits.slice(code.length)] : [DEFAULT, d]
}

/**
 * "+50688887777" → "+506 8888 7777", for reading back: 8 digits in fours, 9 in threes ("+351 912 000 001"), 10 as
 * 3-3-4, anything else in threes (the QA pass, 29 Nov: "+351 9120 0000 1")
 */
export function showPhone(v: string): string {
  if (!/^\+\d+$/.test(v)) return v
  const [code, rest] = splitPhone(v)
  if (rest.startsWith('+')) return v
  const groups = rest.length === 8 ? [4, 4] : rest.length === 10 ? [3, 3, 4] : null
  if (groups) { let at = 0; return `+${code} ${groups.map(n => rest.slice(at, at += n)).join(' ')}` }
  return `+${code} ${rest.replace(/(\d{3})(?=\d)/g, '$1 ')}`
}

/** The code and the number, as one "+…" string; a number with its own "+" or "00" keeps it */
export function joinPhone(code: string, number: string): string {
  const n = number.replace(/[\s().-]/g, '')
  if (/^(\+|00)/.test(n)) return n.replace(/^00/, '+')
  const local = n.replace(/\D/g, '').replace(/^0+/, '')
  return local ? `+${code}${local}` : ''
}

/** A flag from the ISO code: two regional-indicator letters (no images; Sonia, 28 Nov: "here we should add flags") */
const flag = (iso: string) => String.fromCodePoint(...[...iso.toUpperCase()].map(c => 0x1f1e6 + c.charCodeAt(0) - 65))
const OPTIONS: ComboOption[] = [
  ...FIRST.map(([n, c, i]) => ({ value: n, label: n, hint: `+${c}`, lead: <span className="sb-flag" aria-hidden="true">{flag(i)}</span>, group: 'Common', keywords: i })),
  ...REST.map(([n, c, i]) => ({ value: n, label: n, hint: `+${c}`, lead: <span className="sb-flag" aria-hidden="true">{flag(i)}</span>, group: 'All countries', keywords: i })),
]

export function PhoneField({ value, onChange, label = 'WhatsApp number' }: { value: string; onChange: (v: string) => void; label?: string }) {
  // The list's choice is kept here: "+1" is shared by several countries, so the name picked stays picked
  const [start] = useState(() => splitPhone(value))
  const [pick, setPick] = useState(() => ALL.find(([, c]) => c === start[0])?.[0] ?? FIRST[0][0])
  const [number, setNumber] = useState(start[1])
  const code = ALL.find(([n]) => n === pick)?.[1] ?? DEFAULT
  const own = /^(\+|00)/.test(number.trim())
  return (
    <div className="sb-phone">
      <ComboBox className="sb-phone__cc" label="Country code" searchLabel="Search countries or +code" options={OPTIONS} value={pick} disabled={own}
        renderValue={o => <><span className="sb-flag" aria-hidden="true">{own ? '' : flag(ALL.find(([n]) => n === o?.value)?.[2] ?? 'CR')}</span><b>{own ? '+' : `+${code}`}</b></>}
        onChange={n => { setPick(n); onChange(joinPhone(ALL.find(([x]) => x === n)?.[1] ?? DEFAULT, number)) }} />
      <input className="sb-phone__num" type="tel" inputMode="tel" value={number} autoComplete="tel-national" aria-label={label}
        placeholder={code === '506' ? 'Number, e.g. 8888 7777' : 'Number'}
        onChange={e => { setNumber(e.target.value); onChange(joinPhone(code, e.target.value)) }} />
    </div>
  )
}
