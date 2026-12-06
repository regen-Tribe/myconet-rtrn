'use client'
import { useState, useMemo } from 'react'
import Link from 'next/link'
import { computeMatch, type Bio } from '@/modules/m01-network/lib/match-score'
import MembersViews from './MembersViews'
import { Button as V4Button, Chip, ChipRow, EmptyState, Icon as V4Icon, PageHeader, InlineIcon } from '@/core/components/v4'
import { PersonCardV4 } from './PersonCardV4'

const ROLE_FILTERS = [
  { value: 'all',                     label: 'All Types' },
  { value: 'Exploring',               label: 'Exploring' },
  { value: 'Community Member',        label: 'Community Member' },
  { value: 'Vision Holder',           label: 'Vision Holder' },
  { value: 'Service Provider',        label: 'Service Provider' },
  { value: 'Resource Holder - Land',  label: 'Resource Holder – Land' },
  { value: 'Resource Holder - Money', label: 'Resource Holder – Money' },
]

interface Profile {
  id: string
  username: string
  first_name: string | null
  last_name: string | null
  headline: string | null
  country: string | null
  city: string | null
  avatar_url: string | null
  user_types: string[] | null
}

interface Props {
  profiles: Profile[]
  bioMap: Record<string, NonNullable<Bio>>
  myBio: Bio
  isLoggedIn: boolean
}

export default function DiscoverClient({ profiles, bioMap, myBio, isLoggedIn }: Props) {
  const [searchQuery, setSearchQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [debouncedQuery, setDebouncedQuery] = useState('')

  const members = useMemo(() => {
    let list = profiles.map(p => {
      const bio = bioMap[p.id] ?? null
      const { score, reasons } = computeMatch(myBio, bio)
      return { profile: p, bio, score, reasons }
    })

    if (debouncedQuery.trim()) {
      const q = debouncedQuery.toLowerCase()
      list = list.filter(({ profile: p, bio }) =>
        (p.first_name ?? '').toLowerCase().includes(q) ||
        (p.last_name ?? '').toLowerCase().includes(q) ||
        (p.username ?? '').toLowerCase().includes(q) ||
        (p.city ?? '').toLowerCase().includes(q) ||
        (p.country ?? '').toLowerCase().includes(q) ||
        (p.headline ?? '').toLowerCase().includes(q) ||
        (bio?.skills ?? []).some((s: string) => s.toLowerCase().includes(q)) ||
        (bio?.interests ?? []).some((i: string) => i.toLowerCase().includes(q))
      )
    }

    if (roleFilter !== 'all') {
      list = list.filter(({ profile: p }) => (p.user_types ?? []).includes(roleFilter))
    }

    return list.sort((a, b) => b.score - a.score)
  }, [profiles, bioMap, myBio, debouncedQuery, roleFilter])

  const hasFilters = !!debouncedQuery || roleFilter !== 'all'

  // The v4 look: one search box (searches as you type), member types as chips, uniform cards best match first
  return (
    <div className="v4-page">
      <PageHeader eyebrow="Members" title="Discover" subtitle="Find people by name, skill, interest, place or what kind of member they are." />
      <MembersViews signedIn={isLoggedIn} className="mbv--page" />
      {!isLoggedIn && (<p className="v4-hint"><InlineIcon name="lock" /> <Link href="/auth/login">Sign in</Link> to see each person’s skills and how well you match.</p>)}
      <div className="mb4-find">
        <label className="mb4-search">
          <V4Icon name="search" size={17} />
          <input type="search" className="mb4-search__input" value={searchQuery} placeholder="Search by name, skill, interest or place"
            onChange={e => { setSearchQuery(e.target.value); setDebouncedQuery(e.target.value) }} />
          {searchQuery && <button type="button" className="mb4-search__clear" aria-label="Clear search" onClick={() => { setSearchQuery(''); setDebouncedQuery('') }}><V4Icon name="x" size={14} /></button>}
        </label>
        <ChipRow>
          {ROLE_FILTERS.map(r => <Chip key={r.value} on={roleFilter === r.value} onClick={() => setRoleFilter(r.value)}>{r.value === 'all' ? 'Everyone' : r.label}</Chip>)}
        </ChipRow>
      </div>
      {hasFilters && <p className="mb4-count">{members.length} of {profiles.length} people</p>}
      {members.length === 0
        ? <EmptyState icon="search" title="No one found" text={hasFilters ? 'Try other words or another member type.' : 'No other members yet.'} />
        : <div className="mb4-grid">{members.map(({ profile: p, bio, score, reasons }) => (
            <PersonCardV4 key={p.id} p={{
              id: p.id, username: p.username, avatar: p.avatar_url,
              name: [p.first_name, p.last_name].filter(Boolean).join(' ') || p.username || 'Someone',
              sub: p.headline || [p.city, p.country].filter(Boolean).join(', ') || (p.username ? `@${p.username}` : null),
              score: isLoggedIn ? score : null, reason: isLoggedIn ? reasons.slice(0, 2).join(' · ') : null,
              tags: isLoggedIn ? [...(bio?.skills ?? []), ...(bio?.interests ?? [])] : null,
            }} />
          ))}</div>}
      {!isLoggedIn && false && <div style={{ display: 'flex', gap: 8, marginTop: 18 }}><V4Button href="/auth/signup">Create an account</V4Button><V4Button variant="secondary" href="/auth/login">Sign in</V4Button></div>}
    </div>
  )
}
