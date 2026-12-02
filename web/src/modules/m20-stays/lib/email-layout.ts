/**
 * One layout for every stay email (Sonia, 28 Nov: the guest's "We got your request" was two plain lines). Email-safe:
 * tables and inline styles, 600px wide at most, a bulletproof button that Outlook draws too, light colours that stay
 * readable when a mail app darkens them (and a dark version for the apps that ask), and a plain-text part with the
 * same words. Top to bottom: the logo, a short headline, a few lines, the summary card, one button, what happens
 * next, a small footer (how to reach the team, why they got it). "Protopia Portal", never MyCoNet.
 *
 * Kept plain enough for Gmail's spam filter (28 Nov: the first emails in this layout went to Spam, sent from a Gmail
 * account with links to workers.dev): no hidden text (no hidden preview line padded with invisible characters), no
 * images from another host than the portal's own (the logo and place photos live on Supabase storage, a host phishing
 * mail often uses: they come through the portal's `/email-img/…`, `email-images.ts`), and one link to the portal, the
 * button. The old two-line emails had none of these and reached the inbox; the headers (smtp.ts) are the same for both.
 */
import { emailImageUrl } from './email-images'
import type { StayMessage } from './messages'

const BRAND_MARK = process.env.NEXT_PUBLIC_BRAND_MARK || ''

const C = {
  page: '#F3F1EC', card: '#FFFFFF', soft: '#F7F5F0', line: '#E4E0D6', text: '#1D2420', muted: '#5F6862', faint: '#8A918C',
  green: '#2E6B45', greenSoft: '#E5EFE8', red: '#9B3B2E', redSoft: '#F6E6E3',
}
const FONT = `-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif`

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

function button(label: string, url: string) {
  // A table cell with a background: Outlook draws it as a square button, everyone else as a pill
  return `<table role="presentation" border="0" cellspacing="0" cellpadding="0" style="margin:0 auto"><tr>
<td align="center" bgcolor="${C.green}" class="btn" style="border-radius:999px;background:${C.green}">
<a href="${esc(url)}" target="_blank" style="display:inline-block;padding:14px 30px;font-family:${FONT};font-size:16px;font-weight:600;line-height:20px;color:#FFFFFF;text-decoration:none;border-radius:999px">${esc(label)}</a>
</td></tr></table>`
}

function card(m: StayMessage, siteUrl: string) {
  const c = m.card
  if (!c) return ''
  const photo = emailImageUrl(c.photo, siteUrl)
  const pill = c.status ? `<span class="pill" style="display:inline-block;font-family:${FONT};padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;line-height:18px;background:${c.status.tone === 'bad' ? C.redSoft : C.greenSoft};color:${c.status.tone === 'bad' ? C.red : C.green}">${esc(c.status.label)}</span>` : ''
  const rows = c.rows.filter(r => r.value).map((r, i) => `<tr>
<td class="muted" valign="top" style="padding:${i ? '9px' : '0'} 12px 0 0;font-family:${FONT};font-size:14px;line-height:20px;color:${C.muted};white-space:nowrap;width:1%">${esc(r.label)}</td>
<td class="text" valign="top" style="padding:${i ? '9px' : '0'} 0 0;font-family:${FONT};font-size:14px;line-height:20px;color:${C.text};font-weight:${r.strong ? '700' : '500'}">${r.url ? `<a href="${esc(r.url)}" style="color:${C.green};text-decoration:underline">${esc(r.value)}</a>` : esc(r.value)}</td>
</tr>`).join('')
  return `<tr><td style="padding:22px 28px 4px" class="px">
<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" class="card2" style="border:1px solid ${C.line};border-radius:14px;background:${C.soft};border-collapse:separate;overflow:hidden">
${photo ? `<tr><td style="padding:0;line-height:0;font-size:0"><img src="${esc(photo)}" width="542" alt="${esc(c.title ?? '')}" style="display:block;width:100%;max-width:542px;height:auto;border:0;border-radius:13px 13px 0 0"></td></tr>` : ''}
<tr><td style="padding:16px 18px 18px">
${c.title || pill ? `<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0"><tr>
<td class="text" style="font-family:${FONT};font-size:18px;font-weight:700;line-height:24px;color:${C.text}">${esc(c.title ?? '')}</td>
${pill ? `<td align="right" valign="middle" style="padding-left:8px;white-space:nowrap">${pill}</td>` : ''}
</tr></table>` : ''}
${rows ? `<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-top:${c.title || pill ? '12px' : '0'}">${rows}</table>` : ''}
${c.note ? `<p class="muted" style="margin:12px 0 0;font-family:${FONT};font-size:13px;line-height:18px;color:${C.muted}">${esc(c.note)}</p>` : ''}
</td></tr></table>
</td></tr>`
}

export function renderEmail(m: StayMessage, portal: string, siteUrl: string) {
  const logo = emailImageUrl(BRAND_MARK, siteUrl)
  const lines = m.lines.slice(0, 3).map(l => `<p class="text" style="margin:0 0 10px;font-family:${FONT};font-size:16px;line-height:24px;color:${C.text}">${esc(l)}</p>`).join('\n')
  // The team's emails put the facts first, to act fast (the card right under the headline)
  const links = (m.links ?? []).map(l => `<a href="${esc(l.url)}" style="color:${C.green};font-weight:600;text-decoration:underline">${esc(l.label)}</a>`).join(' &nbsp;·&nbsp; ')
  const html = `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<title>${esc(m.subject)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<style>
  body{margin:0;padding:0;width:100%!important;-webkit-text-size-adjust:100%}
  a{color:${C.green}}
  @media (max-width:620px){ .px{padding-left:18px!important;padding-right:18px!important} .h1{font-size:22px!important;line-height:28px!important} }
  @media (prefers-color-scheme:dark){
    .page{background:#111513!important} .main{background:#1A201C!important} .card2{background:#222923!important;border-color:#334037!important}
    .text,.h1{color:#ECEFEA!important} .muted{color:#A9B2AB!important} .faint{color:#8A948C!important} .rule{border-color:#334037!important}
    .pill{background:#244330!important;color:#BFE3CB!important}
  }
  [data-ogsc] .text,[data-ogsc] .h1{color:#ECEFEA!important} [data-ogsc] .muted{color:#A9B2AB!important}
</style>
</head>
<body class="page" style="margin:0;padding:0;background:${C.page}">
<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" class="page" style="background:${C.page}">
<tr><td align="center" style="padding:24px 12px">
<!--[if mso]><table role="presentation" width="600" border="0" cellspacing="0" cellpadding="0"><tr><td><![endif]-->
<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width:600px">
<tr><td align="center" style="padding:4px 0 18px">
<table role="presentation" border="0" cellspacing="0" cellpadding="0"><tr>
${logo ? `<td valign="middle" style="padding-right:10px"><table role="presentation" border="0" cellspacing="0" cellpadding="0"><tr><td bgcolor="#FFFFFF" style="background:#FFFFFF;border-radius:999px;padding:5px;line-height:0"><img src="${esc(logo)}" width="32" height="32" alt="" style="display:block;width:32px;height:32px;border:0"></td></tr></table></td>` : ''}
<td valign="middle" class="text" style="font-family:${FONT};font-size:20px;font-weight:700;letter-spacing:-0.2px;color:${C.text}">${esc(portal.replace(/ Portal$/, ''))}</td>
</tr></table>
</td></tr>
<tr><td class="main" style="background:${C.card};border-radius:18px">
<table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
<tr><td class="px" style="padding:30px 28px 0">
<h1 class="h1" style="margin:0 0 ${m.cardFirst ? '0' : '12px'};font-family:${FONT};font-size:24px;line-height:30px;font-weight:700;color:${C.text}">${esc(m.headline)}</h1>
${m.cardFirst ? '' : lines}
</td></tr>
${card(m, siteUrl)}
${m.cardFirst && m.lines.length ? `<tr><td class="px" style="padding:18px 28px 0">${lines}</td></tr>` : ''}
<tr><td align="center" class="px" style="padding:24px 28px ${links ? '10px' : '6px'}">${button(m.button.label, m.button.url)}</td></tr>
${links ? `<tr><td align="center" class="px" style="padding:4px 28px 6px;font-family:${FONT};font-size:14px;line-height:20px">${links}</td></tr>` : ''}
${m.next ? `<tr><td class="px" style="padding:18px 28px 0"><table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0"><tr>
<td class="rule" style="border-top:1px solid ${C.line};padding-top:16px;font-family:${FONT};font-size:14px;line-height:21px"><span class="muted" style="color:${C.muted}"><strong class="text" style="color:${C.text}">What happens next:</strong> ${esc(m.next)}</span></td>
</tr></table></td></tr>` : ''}
<tr><td style="padding:0 0 28px;font-size:0;line-height:0">&nbsp;</td></tr>
</table>
</td></tr>
<tr><td align="center" class="px" style="padding:18px 28px 8px;font-family:${FONT};font-size:12px;line-height:18px;color:${C.faint}">
<p class="faint" style="margin:0 0 6px;color:${C.faint}">${esc(m.reach)}</p>
<p class="faint" style="margin:0 0 6px;color:${C.faint}">${esc(m.why)}</p>
<p class="faint" style="margin:0;color:${C.faint}">${esc(portal)}</p>
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`

  const rows = m.card ? [
    '',
    ...(m.card.title ? [m.card.title + (m.card.status ? ` (${m.card.status.label})` : '')] : []),
    ...m.card.rows.filter(r => r.value).map(r => `${r.label}: ${r.value}${r.url ? ` (${r.url})` : ''}`),
    ...(m.card.note ? [m.card.note] : []),
  ] : []
  const text = [
    m.headline, '',
    ...(m.cardFirst ? [...rows.slice(1), ''] : []),
    ...m.lines.slice(0, 3),
    ...(m.cardFirst ? [] : rows),
    '', `${m.button.label}: ${m.button.url}`,
    ...(m.links ?? []).map(l => `${l.label}: ${l.url}`),
    ...(m.next ? ['', `What happens next: ${m.next}`] : []),
    '', '--', m.reach, m.why, portal,
  ].join('\n')
  return { subject: m.subject.slice(0, 200), html, text }
}
