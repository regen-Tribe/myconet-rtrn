// Run: cd web && npm test (node --test; Node reads TypeScript itself)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fmtDate, fmtDateRange, formatDeadline, toDate, plural, initials, esc } from './format.ts'

const FRI = '2026-12-04T14:30:00Z' // Friday 4 December 2026, 14:30 UTC
const UTC = { timeZone: 'UTC' }

test('fmtDate writes every style day first, in English, the same everywhere', () => {
  const cases: [Parameters<typeof fmtDate>[1], string][] = [
    ['day', '4 Dec'], ['weekday', 'Fri 4 Dec'], ['year', '4 Dec 2026'], ['weekdayYear', 'Fri 4 Dec 2026'],
    ['long', 'Friday 4 December'], ['longYear', '4 December 2026'], ['dow', 'Fri'], ['dowDay', 'Fri 4'], ['month', 'Dec'],
    ['monthLong', 'December'], ['monthYear', 'Dec 2026'], ['monthLongYear', 'December 2026'], ['time', '14:30'],
    ['hour', '14:00'], ['dayTime', '4 Dec, 14:30'], ['weekdayTime', 'Fri 14:30'], ['yearTime', '4 Dec 2026, 14:30'],
  ]
  for (const [style, want] of cases) assert.equal(fmtDate(FRI, style, UTC), want, style)
})

test('fmtDate defaults to "4 Dec"', () => {
  assert.equal(fmtDate(FRI, undefined, UTC), '4 Dec')
})

test('September is "Sep", not en-GB\'s "Sept"', () => {
  assert.equal(fmtDate('2026-09-05', 'weekday'), 'Sat 5 Sep')
})

test('a time zone moves the day and the hour', () => {
  assert.equal(fmtDate('2026-12-04T23:30:00Z', 'dayTime', { timeZone: 'Asia/Tokyo' }), '5 Dec, 08:30')
  assert.equal(fmtDate('2026-07-01T12:00:00Z', 'time', { timeZone: 'Europe/Lisbon' }), '13:00')
})

test('midnight is 00, never 24', () => {
  assert.equal(fmtDate('2026-12-04T00:05:00Z', 'time', UTC), '00:05')
})

test('a date-only string is that calendar day in any time zone of the runtime', () => {
  assert.equal(fmtDate('2026-12-04', 'weekday'), 'Fri 4 Dec')
  assert.equal(toDate('2026-12-04')?.toISOString(), '2026-12-04T12:00:00.000Z')
})

test('accepts a Date and epoch ms', () => {
  assert.equal(fmtDate(new Date(FRI), 'year', UTC), '4 Dec 2026')
  assert.equal(fmtDate(Date.parse(FRI), 'year', UTC), '4 Dec 2026')
})

test('missing or unreadable dates', () => {
  assert.equal(fmtDate(null), '—')
  assert.equal(fmtDate(undefined), '—')
  assert.equal(fmtDate(''), '—')
  assert.equal(fmtDate('not a date'), '—')
  assert.equal(fmtDate(null, 'day', { empty: '' }), '')
  assert.equal(formatDeadline(null), 'No deadline')
  assert.equal(formatDeadline('2026-12-04'), '4 Dec 2026')
})

test('yearIfOther adds the year only when it is another year', () => {
  const thisYear = new Date().getUTCFullYear()
  assert.equal(fmtDate(`${thisYear}-03-02`, 'day', { yearIfOther: true }), '2 Mar')
  assert.equal(fmtDate(`${thisYear - 1}-03-02`, 'day', { yearIfOther: true }), `2 Mar ${thisYear - 1}`)
  assert.equal(fmtDate(`${thisYear - 1}-03-02`, 'monthLong', { yearIfOther: true }), `March ${thisYear - 1}`)
})

test('fmtDateRange says the shared parts once', () => {
  assert.equal(fmtDateRange('2026-12-05', '2026-12-12'), '5–12 Dec 2026')
  assert.equal(fmtDateRange('2026-11-28', '2026-12-04'), '28 Nov – 4 Dec 2026')
  assert.equal(fmtDateRange('2026-12-28', '2027-01-04'), '28 Dec 2026 – 4 Jan 2027')
  assert.equal(fmtDateRange('2026-12-05', '2026-12-05'), '5 Dec 2026')
  assert.equal(fmtDateRange('2026-12-05', '2026-12-12', { year: false }), '5–12 Dec')
  assert.equal(fmtDateRange('2026-11-28', '2026-12-04', { year: false }), '28 Nov – 4 Dec')
  assert.equal(fmtDateRange('2026-12-05', null), '5 Dec 2026')
  assert.equal(fmtDateRange(null, null), '—')
})

test('plural', () => {
  assert.equal(plural(1, 'task'), '1 task')
  assert.equal(plural(0, 'task'), '0 tasks')
  assert.equal(plural(3, 'person', 'people'), '3 people')
})

test('initials', () => {
  assert.equal(initials('Ana Maria Lima'), 'AL')
  assert.equal(initials('ana'), 'A')
  assert.equal(initials('  Ömer  Şahin '), 'ÖŞ')
  assert.equal(initials('(Kitchen) team'), 'KT')
  assert.equal(initials(''), '?')
  assert.equal(initials(null), '?')
  assert.equal(initials('123'), '?')
})

test('esc', () => {
  assert.equal(esc(`<a href="x">Tom & Jerry's</a>`), '&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;')
  assert.equal(esc('plain'), 'plain')
})
