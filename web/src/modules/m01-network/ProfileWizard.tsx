'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/core/lib/supabase/client'
import { useProfileCompletion } from '@/core/contexts/ProfileCompletion'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/core/components/ui/card'
import { AvatarCropper } from '@/core/components/AvatarCropper'
import { uploadAvatarBlob } from '@/core/lib/avatar'
import { HOSTING_QUESTIONS } from '@/core/lib/instance'
import { isJoiningOrAbove } from '@/core/lib/roles'
import { NO_ANSWERS, hostingFacts, loadHostingAnswers, saveHostingAnswers, type HostingAnswers, type Idea } from '@/core/lib/hosting-questions'
import { HOSTING_FIELD_GROUP, HostingQuestions, KeepPosted, type HostingGroup } from '@/modules/m01-network/HostingQuestions'
import { profileMissing } from '@/modules/m01-network/lib/profile-missing'
import { Button as V4Button, Icon as V4Icon, PageHeader } from '@/core/components/v4'
import { Loader2 } from '@/core/components/v4/lucide-compat'
import { SIGNED_IN_PROFILE_COLUMNS, profileDetailsOf, loadPillStats, loadMyVisibility, saveMyVisibility, defaultVisibility, type Level, type SectionKey, type Visibility } from '@/core/lib/public-profile'
import { EyeBar, EyeButton } from '@/modules/m01-network/SectionEye'
import { type PillStats } from '@/core/lib/skills-interests'
import { type Block, DEFAULT, EYES, FIELD_BLOCK, type FormData, type GrowthVisibility, JUMPS, PILL_CATEGORY, STEP_LIST, TAB_PARAM, computeWizardPct, stepOf, websiteUrl, wizardFacts } from './lib/profile-form'
import { AboutFields, AchievementBanner, CompletionMeter, GrowthFields, LinksFields, OffersFields, PersonalityFields, PlaceField, RequestsFields, SignsFields, SkillsFields, TravelFields, TypesField, ValuesFields } from './ProfileSections'
import '@/modules/m01-network/profile-review.css'
import '@/modules/m01-network/members-v4.css'

export default function ProfileWizard() {
  const supabase = createClient()
  const router = useRouter()
  const { setPct } = useProfileCompletion()
  const [step, setStep] = useState(1)
  const [form, setForm] = useState<FormData>(DEFAULT)
  const [userId, setUserId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [avatarUploading, setAvatarUploading] = useState(false)
  const [pendingPhoto, setPendingPhoto] = useState<File | null>(null)
  const [achievementEarned, setAchievementEarned] = useState(false)
  const [stats, setStats] = useState<PillStats>({ count: {}, together: {} })
  const [shared, setShared] = useState<string[]>([])
  const on = (b: Block) => step === stepOf(b)
  // The hosting questions ("hostingQuestions"): kept apart from the profile, read only by the person, admins,
  // the hosts and (diet and allergies) the kitchen
  const [hq, setHq] = useState<HostingAnswers>(NO_ANSWERS)
  const [hqReady, setHqReady] = useState(false)
  const [hqSaved, setHqSaved] = useState({ keep_posted: false })
  const [hqOpen, setHqOpen] = useState<HostingGroup | null>('coming')
  const [hqError, setHqError] = useState<string | null>(null)
  const [role, setRole] = useState('explorer')
  const [suggesting, setSuggesting] = useState<string | null>(null)
  const [allMissing, setAllMissing] = useState(false)
  // Who sees each section (EYES): your choices, whether the eye bar is open, and whether you're shown to members
  const [vis, setVis] = useState<Visibility>(defaultVisibility())
  const [eyeOpen, setEyeOpen] = useState(false)
  const [eyeSaving, setEyeSaving] = useState(false)
  const [eyeSaved, setEyeSaved] = useState(false)
  const [eyeError, setEyeError] = useState<string | null>(null)
  const [shownToMembers, setShownToMembers] = useState(true)
  const [savedAt, setSavedAt] = useState<number | null>(null)

  useEffect(() => {
    if (loading || !userId) return
    const pct = computeWizardPct(form, avatarUrl, HOSTING_QUESTIONS && hqReady ? hq : null)
    setPct(pct)
    if (pct === 100) {
      supabase.from('user_achievements')
        .upsert({ user_id: userId, achievement_key: 'profile_complete' }, { onConflict: 'user_id,achievement_key', ignoreDuplicates: true })
        .then(() => setAchievementEarned(true))
    }
  }, [form, avatarUrl, loading, userId, hq, hqReady])

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/auth/login'); return }
      setUserId(user.id)

      const [profileRes, bioRes, offersRes, requestsRes, growthRes] = await Promise.all([
        supabase.from('user_profiles').select(SIGNED_IN_PROFILE_COLUMNS).eq('id', user.id).single(),
        supabase.from('user_bio').select('*').eq('user_id', user.id).maybeSingle(),
        supabase.from('user_offers').select('*').eq('user_id', user.id).order('created_at'),
        supabase.from('user_requests').select('*').eq('user_id', user.id).order('created_at'),
        supabase.from('user_growth').select('fears, traumas, visibility').eq('user_id', user.id).maybeSingle(),
      ])
      // How many people list each skill and interest (counts only), for the picker's suggestions
      setStats(await loadPillStats(supabase))

      // City, country and kinds of people come from profile_details() (decision #71)
      const p = profileRes.data ? { ...(profileRes.data), ...(await profileDetailsOf(supabase, user.id)) } as any : null
      if (p?.avatar_url) setAvatarUrl(p.avatar_url)
      if (p?.role) setRole(p.role)
      if (HOSTING_QUESTIONS) {
        const { answers, ready } = await loadHostingAnswers(supabase, user.id)
        setHq(answers); setHqReady(ready); setHqSaved({ keep_posted: answers.keep_posted })
        // Open the first group that still has something to answer
        const f = hostingFacts(answers)
        setHqOpen(!f.brings || !f.work ? 'coming' : !f.food ? 'food' : !f.experience ? 'ideas' : null)
      }
      const b = bioRes.data
      const pd = b?.personality_details as any
      const arc = b?.archetypes as any
      const travels = (b?.places_traveling ?? []) as any[]

      setForm({
        first_name: p?.first_name ?? '',
        last_name:  p?.last_name ?? '',
        headline:   p?.headline ?? '',
        public_bio:  p?.public_bio ?? '',
        website_url: p?.website_url ?? '',
        instagram:   p?.instagram ?? '',
        linkedin:    p?.linkedin ?? '',
        twitter:     p?.twitter ?? '',
        country:    p?.country ?? '',
        city:       p?.city ?? '',
        user_types: p?.user_types ?? [],
        skills:     b?.skills ?? [],
        interests:  b?.interests ?? [],
        values_principles: b?.values_principles ?? '',
        what_creating:     b?.what_creating ?? '',
        myersBriggs:       pd?.myersBriggs ?? '',
        ocean: {
          openness:         pd?.ocean?.openness         ?? 50,
          conscientiousness:pd?.ocean?.conscientiousness ?? 50,
          extraversion:     pd?.ocean?.extraversion      ?? 50,
          agreeableness:    pd?.ocean?.agreeableness     ?? 50,
          neuroticism:      pd?.ocean?.neuroticism        ?? 50,
        },
        astrologySun:   arc?.astrology?.sun    ?? '',
        astrologyMoon:  arc?.astrology?.moon   ?? '',
        astrologyRising:arc?.astrology?.rising ?? '',
        humanDesign:    arc?.humanDesign ?? '',
        geneKey:        arc?.geneKey    ?? '',
        mayan:          arc?.mayan      ?? '',
        goals:   b?.goals  ?? '',
        fears:   growthRes.data?.fears ?? '',
        traumas: growthRes.data?.traumas ?? '',
        growthVisibility: (growthRes.data?.visibility as GrowthVisibility | undefined) ?? 'full_members',
        offers: (offersRes.data ?? []).map((o: any) => ({
          id: o.id, title: o.title, description: o.description ?? '',
          category: o.category ?? '', compensation_model: o.compensation_model ?? 'Other', price: o.price ?? '',
        })),
        requests: (requestsRes.data ?? []).map((r: any) => ({
          id: r.id, request_text: r.request_text, category: r.category ?? '', urgency: r.urgency ?? 'normal',
        })),
        placesTraveling: travels.map((t: any) => ({
          location: t.location ?? '', startDate: t.startDate ?? '', endDate: t.endDate ?? '', notes: t.notes ?? '',
        })),
      })
      // Skills you offer under their own name count as shared (the picker's "Sharing")
      setShared(((b?.skills ?? []) as string[]).filter(k => (offersRes.data ?? []).some((o: any) => String(o.title).toLowerCase() === k.toLowerCase())))
      setLoading(false)
      if (EYES) {
        const [v, shownRes] = await Promise.all([
          loadMyVisibility(supabase, user.id, growthRes.data?.visibility),
          supabase.from('user_profiles').select('show_to_members').eq('id', user.id).maybeSingle(),
        ])
        setVis(v)
        setShownToMembers((shownRes.data)?.show_to_members !== false)
      }
      // Design review: /profile/edit?add=headline opens the step with that field (the profile's next step links here),
      // ?tab=links opens a tab, &eye=1 with its eye bar open (from the profile's "change")
      const params = new URLSearchParams(window.location.search)
      if (EYES && params?.get('eye')) setEyeOpen(true)
      const add = params?.get('add')
      const tab = params?.get('tab')
      if (add) jump(add)
      else if (tab && TAB_PARAM[tab]) setStep(TAB_PARAM[tab])
    }
    load()
  }, [])

  const update = <K extends keyof FormData>(key: K, val: FormData[K]) =>
    setForm(prev => ({ ...prev, [key]: val }))

  // Design review: go to a missing field's step, add a first offer / request / travel plan if there's none,
  // and put the cursor in it (the "Still to add" links, and /profile/edit?add=<key> from the profile's next step)
  const [jumpTo, setJumpTo] = useState<string | null>(null)
  function jump(key: string) {
    const j = JUMPS.find(x => x.key === key)
    if (!j) return
    // With the eyes, who sees your Growth is the Growth tab's eye
    if (EYES && key === 'growth') { setStep(TAB_PARAM.growth); setEyeOpen(true); return }
    setStep(FIELD_BLOCK[j.field] ? stepOf(FIELD_BLOCK[j.field]) : j.step)
    if (HOSTING_FIELD_GROUP[j.field]) setHqOpen(HOSTING_FIELD_GROUP[j.field])
    setForm(prev => {
      if (key === 'offer' && !prev.offers.length) return { ...prev, offers: [{ title: '', description: '', category: '', compensation_model: 'Other', price: '' }] }
      if (key === 'request' && !prev.requests.length) return { ...prev, requests: [{ request_text: '', category: '', urgency: 'normal' }] }
      if (key === 'travel' && !prev.placesTraveling.length) return { ...prev, placesTraveling: [{ location: '', startDate: '', endDate: '', notes: '' }] }
      return prev
    })
    setJumpTo(j.field)
  }
  useEffect(() => {
    if (!jumpTo) return
    const t = setTimeout(() => {
      const el = document.getElementById(jumpTo)
      if (!el) return
      el.scrollIntoView({ block: 'center', behavior: 'smooth' })
      const target = el.matches('input, textarea') ? el : el.querySelector<HTMLElement>('input:not([type="file"]):not([type="radio"]), textarea')
      if (target && jumpTo !== 'pe-photo') target.focus({ preventScroll: true })
      el.classList.add('pe4-here')
      setTimeout(() => el.classList.remove('pe4-here'), 1800)
      setJumpTo(null)
    }, 80)
    return () => clearTimeout(t)
  }, [jumpTo, step])

  function handleAvatarPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) setPendingPhoto(file)
    e.target.value = ''
  }

  async function handleAvatarCropped(blob: Blob) {
    if (!userId) return
    setAvatarUploading(true)
    try {
      const url = await uploadAvatarBlob(supabase, userId, blob)
      setAvatarUrl(url)
      setPendingPhoto(null)
    } catch (err: any) {
      alert('Photo upload failed: ' + (err?.message ?? String(err)))
    } finally {
      setAvatarUploading(false)
    }
  }

  async function save() {
    if (!userId) return
    setSaving(true)
    try {
      // Update profile
      await supabase.from('user_profiles').update({
        first_name: form.first_name || null,
        last_name:  form.last_name  || null,
        headline:   form.headline   || null,
        public_bio:  form.public_bio.trim() || null,
        website_url: websiteUrl(form.website_url),
        instagram:   form.instagram.trim() || null,
        linkedin:    form.linkedin.trim() || null,
        twitter:     form.twitter.trim() || null,
        country:    form.country    || null,
        city:       form.city       || null,
        user_types: form.user_types,
      }).eq('id', userId)

      // Upsert bio
      await supabase.from('user_bio').upsert({
        user_id: userId,
        values_principles: form.values_principles || null,
        what_creating:     form.what_creating     || null,
        personality_details: {
          myersBriggs: form.myersBriggs || null,
          ocean: form.ocean,
        },
        archetypes: {
          astrology: {
            sun:    form.astrologySun    || null,
            moon:   form.astrologyMoon   || null,
            rising: form.astrologyRising || null,
          },
          humanDesign: form.humanDesign || null,
          geneKey:     form.geneKey     || null,
          mayan:       form.mayan       || null,
        },
        goals:   form.goals   || null,
        skills:   form.skills,
        interests: form.interests,
        places_traveling: form.placesTraveling.filter(t => t.location.trim()),
      }, { onConflict: 'user_id' })

      // Fears and traumas live apart, shared only with the people chosen
      await supabase.from('user_growth').upsert({
        user_id: userId,
        fears:   form.fears.trim()   || null,
        traumas: form.traumas.trim() || null,
        visibility: form.growthVisibility,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' })

      // Sync offers: delete all then re-insert. With the design review, a shared skill is an offer too (#90)
      await supabase.from('user_offers').delete().eq('user_id', userId)
      let offers = form.offers
      const low = (t: string) => t.trim().toLowerCase()
      const kept = offers.filter(o => !form.skills.some(k => low(k) === low(o.title)) || shared.some(k => low(k) === low(o.title)))
      const added = shared.filter(k => form.skills.some(x => low(x) === low(k)) && !kept.some(o => low(o.title) === low(k)))
        .map(k => ({ title: k, description: '', category: PILL_CATEGORY(k), compensation_model: 'Other', price: '' }))
      offers = [...kept, ...added]
      setForm(prev => ({ ...prev, offers }))
      if (offers.length) {
        await supabase.from('user_offers').insert(
          offers.filter(o => o.title.trim()).map(o => ({
            user_id: userId,
            title: o.title,
            description: o.description || null,
            category: o.category || 'Other', // never null: the column requires one, and a null failed the whole save
            compensation_model: o.compensation_model,
            price: o.price || null,
            is_active: true,
          }))
        )
      }

      // Sync requests: delete all then re-insert
      await supabase.from('user_requests').delete().eq('user_id', userId)
      if (form.requests.length) {
        await supabase.from('user_requests').insert(
          form.requests.filter(r => r.request_text.trim()).map(r => ({
            user_id: userId,
            request_text: r.request_text,
            category: r.category || null,
            urgency: r.urgency,
            is_active: true,
          }))
        )
      }

      // The hosting questions, in their own tables (core/lib/hosting-questions.ts)
      if (HOSTING_QUESTIONS && hqReady) {
        const err = await saveHostingAnswers(supabase, userId, hq, hqSaved)
        setHqError(err ? 'Your answers on this tab couldn’t be saved. Try again in a moment.' : null)
        if (!err) setHqSaved({ keep_posted: hq.keep_posted })
      }
    } finally {
      setSaving(false)
    }
  }

  /** An idea becomes a task idea on the board (Operations › Ideas), linked from the idea */
  async function suggestIdea(idea: Idea) {
    if (!userId || !idea.title.trim()) return
    setSuggesting(idea.id)
    const { data, error } = await supabase.from('projects').insert({
      title: idea.title.trim().slice(0, 120),
      description: `An idea ${form.first_name.trim() || 'a member'} would like to start here (from their profile).`,
      open_for_collaborators: true,
      created_by: userId,
      status: 'pending',
    }).select('id').single()
    if (error || !data) {
      setHqError('That idea couldn’t be added to the board. Try again in a moment.')
    } else {
      const next = { ...hq, ideas: hq.ideas.map(i => (i.id === idea.id ? { ...i, project_id: data.id } : i)) }
      setHq(next)
      const err = hqReady ? await saveHostingAnswers(supabase, userId, next, hqSaved) : null
      setHqError(err ? 'The idea is on the board, but this tab couldn’t be saved. Save again.' : null)
    }
    setSuggesting(null)
  }

  // The open tab stays in view in the sideways row (a link may open the sixth one)
  useEffect(() => {
    if (!EYES || loading) return
    document.querySelector('.pe4-steps--tabs [aria-current]')?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [step, loading])

  // A tap on the eye bar saves at once
  async function pickLevel(section: SectionKey, level: Level) {
    if (!userId) return
    const next = { ...vis, [section]: level }
    setVis(next); setEyeSaving(true); setEyeSaved(false); setEyeError(null)
    const { error } = await saveMyVisibility(supabase, userId, next)
    setEyeSaving(false)
    if (error) { setVis(vis); setEyeError('That couldn’t be saved. Try again in a moment.') }
    else { setEyeSaved(true); setTimeout(() => setEyeSaved(false), 1800) }
  }

  async function saveSection() {
    await save()
    setSavedAt(Date.now())
    setTimeout(() => setSavedAt(null), 2200)
  }

  async function handleNext() {
    await save()
    if (step < STEP_LIST.length) setStep(s => s + 1)
    else router.push('/members/profile')
  }

  if (loading) return (
    <div className="flex items-center justify-center min-h-[400px]">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
    </div>
  )

  const stepData = STEP_LIST[step - 1]
  const StepIcon = stepData.icon
  const progress = (step / STEP_LIST.length) * 100

  const done = profileMissing(wizardFacts(form, avatarUrl, HOSTING_QUESTIONS && hqReady ? hq : null))
  return (
    <div className="v4-page pe4">

      {pendingPhoto && (
        <AvatarCropper
          file={pendingPhoto}
          busy={avatarUploading}
          onCancel={() => setPendingPhoto(null)}
          onCropped={handleAvatarCropped}
        />
      )}

      {/* Achievement banner */}
      {achievementEarned && <AchievementBanner />}

      {/* Header: page header, then the sections as chips */}
      <PageHeader title="Edit profile"
        actions={EYES ? undefined : <V4Button variant="secondary" icon="check" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</V4Button>} />
      {/* The completion meter lives here now, not in the top bar (decisions #11, #60) */}
      <CompletionMeter done={done} showAll={allMissing} onShowAll={() => setAllMissing(true)} onJump={jump} />
      {!EYES && <div className="pe4-bar" aria-hidden><i style={{ width: `${progress}%` }} /></div>}
      <nav className={`v4-chiprow pe4-steps${EYES ? ' pe4-steps--tabs' : ''}`} aria-label={EYES ? 'Sections of your profile' : 'Profile steps'}>
        {STEP_LIST.map(s => (
          <button key={s.id} type="button" onClick={() => { setStep(s.id); setEyeOpen(false) }} className={`v4-chip${s.id === step ? ' v4-chip--on' : ''}`} aria-current={s.id === step ? (EYES ? 'page' : 'step') : undefined}>
            {!EYES && s.id < step && <V4Icon name="check" size={13} />}{s.title}
          </button>
        ))}
      </nav>

      <Card className="border-card-border pe4-card">
        <CardHeader>
          {EYES ? (() => {
            const key = (stepData as { key?: string }).key as SectionKey | 'you' | undefined
            if (!key) return null
            return (
              <>
                <div className="se-head">
                  <CardTitle className="pe4-title">{stepData.title}</CardTitle>
                  <EyeButton level={key === 'you' ? null : vis[key]} fixed={key === 'you'} open={eyeOpen} onToggle={() => setEyeOpen(o => !o)} />
                </div>
                {eyeOpen && <EyeBar section={key} level={key === 'you' ? null : vis[key]} shownToMembers={shownToMembers} saving={eyeSaving} saved={eyeSaved} onPick={l => key !== 'you' && pickLevel(key, l)} />}
                {eyeError && <p className="se-bar__line" role="alert">{eyeError}</p>}
              </>
            )
          })() : (
            <>
              <CardTitle className="flex items-center gap-2 pe4-title">
                <StepIcon className="h-5 w-5 text-primary" />
                {stepData.title}
              </CardTitle>
              <CardDescription className="pe4-desc">{stepData.description}</CardDescription>
            </>
          )}
        </CardHeader>
        <CardContent className="space-y-6 pe4-body">

          {/* ── Step 1: Basic Info (design review: About) ── */}
          {on('basic') && <AboutFields form={form} update={update} avatarUrl={avatarUrl} avatarUploading={avatarUploading} onAvatarPick={handleAvatarPick} />}
          {on('links') && (
            <LinksFields form={form} update={update}>
              {HOSTING_QUESTIONS && <KeepPosted value={hq.keep_posted} onChange={v => setHq(prev => ({ ...prev, keep_posted: v }))} />}
            </LinksFields>
          )}
          {on('hosting') && HOSTING_QUESTIONS && (
            <HostingQuestions value={hq} onChange={setHq} open={hqOpen} onOpen={setHqOpen}
              onSuggest={isJoiningOrAbove(role) ? suggestIdea : undefined} suggesting={suggesting} note={!EYES} />
          )}
          {HOSTING_QUESTIONS && (on('hosting') || on('posted')) && (
            !hqReady
              ? <p className="hq-wait">Saving these answers opens once the database is updated.</p>
              : hqError && <p className="hq-error" role="alert">{hqError}</p>
          )}
          {on('place') && <PlaceField form={form} onPlace={(city, country) => setForm(prev => ({ ...prev, city, country }))} />}
          {on('types') && <TypesField form={form} update={update} />}
          {on('tags') && <SkillsFields form={form} update={update} stats={stats} shared={shared} onShared={setShared} />}

          {/* ── Step 2: Values & Purpose (design review: on About, values as names) ── */}
          {on('values') && <ValuesFields form={form} update={update} />}

          {/* ── Step 3: Personality ── */}
          {on('personality') && <PersonalityFields form={form} update={update} />}

          {/* ── Step 4: Archetypes ── */}
          {on('archetypes') && <SignsFields form={form} update={update} />}

          {/* ── Step 5: Goals & Growth ── */}
          {on('growth') && <GrowthFields form={form} update={update} />}

          {/* ── Step 6: Offers ── */}
          {on('offers') && <OffersFields form={form} update={update} />}

          {/* ── Step 7: Requests ── */}
          {on('requests') && <RequestsFields form={form} update={update} />}

          {/* ── Step 8: Travel Plans ── */}
          {on('travel') && <TravelFields form={form} update={update} />}

        </CardContent>
      </Card>

      {EYES ? (
        <div className="pe4-nav pe4-nav--save">
          {savedAt && <span className="pe4-saved" role="status">Saved</span>}
          <V4Button onClick={saveSection} disabled={saving} icon="check">{saving ? 'Saving…' : 'Save'}</V4Button>
        </div>
      ) : (
        <div className="pe4-nav">
          <V4Button variant="secondary" icon="left" onClick={() => setStep(s => s - 1)} disabled={step === 1}>Previous</V4Button>
          <V4Button onClick={handleNext} disabled={saving} icon={step === STEP_LIST.length ? 'check' : undefined}>
            {saving ? 'Saving…' : step === STEP_LIST.length ? ('Save') : <>Save & continue <V4Icon name="right" size={16} /></>}
          </V4Button>
        </div>
      )}
    </div>
  )
}
