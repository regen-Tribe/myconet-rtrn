'use client'

import { Icon, InlineIcon } from '@/core/components/v4'
import React, { useState, useEffect, useMemo, useRef } from 'react'
import { FW_DATA, type StepDef } from '@/modules/m04-blueprint/lib/wizard-data'
import { useBranding } from '@/core/components/BrandingProvider'
import { useRouter } from 'next/navigation'
import { aiPickBranding, extractPdfImages, releasePdfImages, suggestBranding, type PdfImage } from '@/modules/m04-blueprint/lib/pdf-images'
import { mergeAnswers, scanDocument, type AnswerMeta, type ScanProgress } from '@/modules/m04-blueprint/lib/doc-scan'
import { extractPdfText } from '@/modules/m04-blueprint/lib/pdf-text'
import DocumentKindPicker from '@/modules/assistant/DocumentKindPicker'
import { addToLibrary, titleFromFile, type DocKind } from '@/modules/assistant/lib/library'
import { setBrandingImage } from '@/modules/m04-blueprint/lib/branding-upload'
import { FOUND_CIRCLES_KEY, type FoundCircle } from '@/modules/m04-blueprint/lib/circle-setup'
import { crawlSite, SITE_MAX_PAGES, type SiteCrawl } from '@/modules/m04-blueprint/lib/site-crawl'
import { plural } from '@/core/lib/format'
import { type Values } from '@/modules/m04-blueprint/lib/blueprint-compute'

// ── Field catalog (for AI import) ────────────────────────────────────────────

interface FieldCatalogEntry {
  id: string; kind: 'text' | 'slider' | 'check'; phase: string; step: string; label: string; help: string
}

/** A step (or one section of it), or `circles` for the Circles step's own scan. */
export interface ImportScope { step?: StepDef; section?: string; circles?: boolean }

function buildFieldCatalog(scope?: ImportScope): FieldCatalogEntry[] {
  const catalog: FieldCatalogEntry[] = []
  if (scope?.circles) return catalog
  const scopedStepId = scope?.step?.id ?? null
  const scopedSection = scope?.section ?? null
  FW_DATA.phases.forEach(phase => {
    phase.steps.forEach(step => {
      if (step.kind === 'gate') return
      if (scopedStepId && step.id !== scopedStepId) return
      if (!scopedSection || scopedSection === 'fields') {
        (step.fields ?? []).forEach(f => catalog.push({ id: f.id, kind: 'text', phase: phase.name, step: step.title ?? '', label: f.label, help: f.help ?? '' }))
      }
      if (!scopedSection || scopedSection === 'sliders') {
        (step.sliders ?? []).forEach(s => catalog.push({ id: s.id, kind: 'slider', phase: phase.name, step: step.title ?? '', label: s.label, help: 'Score 0-10' }))
      }
      if (!scopedSection || scopedSection === 'checklist') {
        (step.checklist ?? []).forEach(c => {
          catalog.push({ id: c.id, kind: 'check', phase: phase.name, step: step.title ?? '', label: c.text, help: 'Yes/No' })
          catalog.push({ id: c.id + '_note', kind: 'text', phase: phase.name, step: step.title ?? '', label: 'Notes for: ' + c.text, help: 'Short note describing how this is handled.' })
        })
      }
    })
  })
  return catalog
}

// ── FileDropzone ──────────────────────────────────────────────────────────────

function FileDropzone({ onFile, fileName, disabled = false }: { onFile: (f: File) => void; fileName: string; disabled?: boolean }) {
  const [dragOver, setDragOver] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <div
      className="dropzone"
      style={{ border: `2px dashed ${dragOver ? 'var(--accent)' : 'var(--rule)'}`, borderRadius: 4, padding: '28px 20px', textAlign: 'center', background: dragOver ? 'var(--accent-soft)' : 'var(--bg-2)', cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.5 : 1, transition: 'all 120ms' }}
      onClick={() => { if (!disabled) inputRef.current?.click() }}
      onDragOver={e => { e.preventDefault(); if (!disabled) setDragOver(true) }}
      onDragLeave={() => setDragOver(false)}
      onDrop={e => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files[0]; if (f && !disabled) onFile(f) }}
    >
      <input ref={inputRef} type="file" accept=".pdf,.txt,.md,.markdown,.json,text/*,application/pdf" style={{ display: 'none' }} onChange={e => { if (e.target.files?.[0]) onFile(e.target.files[0]) }} />
      <div style={{ marginBottom: 8, color: 'var(--ink-2)' }}><Icon name="file" size={30} /></div>
      <div style={{ fontFamily: 'var(--display)', fontSize: 18 }}>
        {disabled ? 'Choose what kind of document it is first' : fileName ? <span>Loaded: <strong>{fileName}</strong></span> : 'Drop a document, or click to browse'}
      </div>
      <div style={{ fontSize: 11, color: 'var(--ink-3)', marginTop: 6, fontFamily: 'var(--mono)', letterSpacing: '0.1em' }}>.PDF · .TXT · .MD · .JSON · plain text</div>
    </div>
  )
}

// ── ImportModal ───────────────────────────────────────────────────────────────

export function ImportModal({ onClose, onApply, currentValues, scope, canSetBranding = false }: {
  onClose: () => void; onApply: (vals: Values) => void; currentValues: Values; scope?: ImportScope
  /** Admins: full PDF imports also suggest a logo and banner from the document's images */
  canSetBranding?: boolean
}) {
  const router = useRouter()
  const branding = useBranding()
  const [pdfImages, setPdfImages] = useState<PdfImage[]>([])
  const [pick, setPick] = useState<{ logo: string | null; banner: string | null }>({ logo: null, banner: null })
  const [applying, setApplying] = useState(false)
  const [aiPicked, setAiPicked] = useState<{ logo: string | null; banner: string | null }>({ logo: null, banner: null })
  const stopImages = useRef(false)
  const [lookingForImages, setLookingForImages] = useState(false)
  const [imageStatus, setImageStatus] = useState('')
  const [applyError, setApplyError] = useState('')
  const suggestions = useMemo(() => suggestBranding(pdfImages), [pdfImages])
  // Object URLs for the thumbnails are freed when the images change or the modal closes
  useEffect(() => () => releasePdfImages(pdfImages), [pdfImages])

  const [stage, setStage] = useState<'upload' | 'extracting' | 'scanning' | 'review' | 'error'>('upload')
  const [scanProgress, setScanProgress] = useState<ScanProgress | null>(null)
  // Asked before every upload: every document goes into the library, shareable or sensitive
  const [docKind, setDocKind] = useState<DocKind | null>(null)
  const [libraryStatus, setLibraryStatus] = useState<'' | 'saving' | 'saved' | string>('')
  const [finishingImages, setFinishingImages] = useState(false)
  // Elapsed time on the progress screen, so a long scan never looks stuck
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (stage !== 'extracting' && stage !== 'scanning') return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [stage])
  const [answerMeta, setAnswerMeta] = useState<Record<string, AnswerMeta>>({})
  const [gaps, setGaps] = useState<string[]>([])
  const [failedParts, setFailedParts] = useState(0)
  const [pdfProgress, setPdfProgress] = useState({ current: 0, total: 0 })
  const [docText, setDocText] = useState('')
  const [fileName, setFileName] = useState('')
  const [extracted, setExtracted] = useState<Record<string, unknown> | null>(null)
  const [errorMsg, setErrorMsg] = useState('')
  const [acceptedKeys, setAcceptedKeys] = useState<Record<string, boolean>>({})
  const [wasTruncated, setWasTruncated] = useState(false)
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({})
  // For a question that already has an answer: true replaces it; otherwise the AI's combined answer is used
  const [replaceKeys, setReplaceKeys] = useState<Record<string, boolean>>({})
  const [merged, setMerged] = useState<Record<string, string>>({})
  const [mergeProgress, setMergeProgress] = useState<{ done: number; total: number } | null>(null)
  // Website imports: the address behind each [Page n], so answers cite pages by path
  const [siteUrl, setSiteUrl] = useState('')
  const [fromSite, setFromSite] = useState(false)
  const [pageUrls, setPageUrls] = useState<string[]>([])
  const [siteCapped, setSiteCapped] = useState(false)
  const [siteTried, setSiteTried] = useState(0)
  const stopSite = useRef(false)

  // Logo and banner from a PDF's images; runs alongside the text scan. Never fails the import.
  const findImages = async (file: File) => {
    stopImages.current = false
    setLookingForImages(true)
    setImageStatus('Looking for a logo and banner image…')
    try {
      const images = await extractPdfImages(file, (page, total) => setImageStatus(`Looking for a logo and banner image… page ${page} of ${total}`), stopImages)
      const { logos, banners } = suggestBranding(images)
      let logo = logos[0]?.id ?? null
      let banner = banners[0]?.id ?? null
      const candidates = [...new Map([...logos, ...banners].map(i => [i.id, i])).values()]
      if (candidates.length && !stopImages.current) {
        setImageStatus('Choosing the logo and banner…')
        const ai = await aiPickBranding(candidates)
        if (ai) { logo = ai.logo ?? logo; banner = ai.banner ?? banner; setAiPicked(ai) }
      }
      setPdfImages(images)
      // Preselect the best guesses only where the community has none yet
      setPick({ logo: branding.logo_url ? null : logo, banner: branding.banner_url ? null : banner })
    } catch {
      // Images are a bonus: the text import goes ahead without them
    }
    setLookingForImages(false)
  }

  const saveToLibrary = async (text: string, fileName: string, visibility: DocKind, title = titleFromFile(fileName)) => {
    setLibraryStatus('saving')
    try {
      await addToLibrary({ title, fileName, visibility, content: text })
      setLibraryStatus('saved')
    } catch (e) {
      setLibraryStatus(`Couldn't add it to the library: ${(e as Error).message}`)
    }
  }

  // Dropping a file starts everything: no separate "Scan" click
  const handleFile = async (file: File) => {
    setFileName(file.name)
    setPdfImages([])
    setLibraryStatus('')
    setFromSite(false)
    setPageUrls([])
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
    let text = ''
    try {
      setStartedAt(Date.now())
      if (isPdf) {
        setStage('extracting')
        setPdfProgress({ current: 0, total: 0 })
        text = await extractPdfText(file, (page, total) => setPdfProgress({ current: page, total }))
      } else {
        text = await new Promise<string>((resolve, reject) => {
          const r = new FileReader(); r.onload = () => resolve(r.result as string); r.onerror = reject; r.readAsText(file)
        })
      }
    } catch (e) {
      setErrorMsg(`Could not read ${isPdf ? 'the PDF' : 'the file'}: ${(e as Error).message}`)
      setStage('error')
      return
    }
    setDocText(text)
    const images = isPdf && canSetBranding && !scope ? findImages(file) : null
    // Save to the assistant's library alongside the scan (never blocks or fails the import)
    const library = docKind ? saveToLibrary(text, file.name, docKind) : null
    await handleScan(text, images, library)
  }

  // A website: the server reads the page and the most useful pages it links to
  const handleSite = async () => {
    if (!docKind || !siteUrl.trim()) return
    setFileName(siteUrl.trim())
    setPdfImages([])
    setLibraryStatus('')
    setFromSite(true)
    setPageUrls([])
    setSiteCapped(false)
    setStartedAt(Date.now())
    setPdfProgress({ current: 0, total: 0 })
    setStage('extracting')
    let site: SiteCrawl
    stopSite.current = false
    try {
      site = await crawlSite(siteUrl, (read, found, tried) => { setPdfProgress({ current: read, total: found }); setSiteTried(tried) }, stopSite)
    } catch (e) {
      setErrorMsg(`Could not read the website: ${(e as Error).message}`)
      setStage('error')
      return
    }
    setSiteCapped(site.capped)
    setFileName(site.site)
    setPageUrls(site.pages.map(p => p.url))
    setPdfProgress({ current: site.pages.length, total: site.pages.length })
    setDocText(site.text)
    const library = saveToLibrary(site.text, `${site.site} (website)`, docKind, site.title ? `${site.title} (website)` : `${site.site} (website)`)
    await handleScan(site.text, null, library)
  }

  const handleScan = async (text: string = docText, images: Promise<void> | null = null, library: Promise<void> | null = null) => {
    if (!text.trim()) { setErrorMsg('Paste some text or upload a file first.'); setStage('upload'); return }
    setStage('scanning'); setErrorMsg('')

    const catalog = buildFieldCatalog(scope)
    setScanProgress(null)
    setMergeProgress(null)
    setMerged({})
    setFinishingImages(false)
    setStartedAt(t => t ?? Date.now())
    try {
      const result = await scanDocument({
        docText: text,
        fields: catalog,
        current: currentValues,
        // Step-scoped imports fill fields only; full scans and the Circles step also look for circles
        wantCircles: !scope?.step,
        onProgress: setScanProgress,
      })
      const merged: Record<string, unknown> = { ...result.values, _summary: result.summary }
      if (result.circles.length) merged.circles = result.circles
      setExtracted(merged)
      setAnswerMeta(result.meta)
      setGaps(scope?.circles ? [] : result.gaps)
      setFailedParts(result.failed)
      setWasTruncated(result.truncated)
      // Answers start ticked unless the AI wasn't sure. Where there's already a written answer,
      // the AI combines the two (never overwritten); a score or yes/no is kept unless you pick the new one
      const accepted: Record<string, boolean> = {}
      const toMerge: { id: string; label: string; current: string; proposed: string }[] = []
      Object.entries(result.values).forEach(([k, v]) => {
        const existing = currentValues[k]
        const hasExisting = existing != null && existing !== ''
        const field = catalog.find(f => f.id === k)
        const combinable = typeof existing === 'string' && field?.kind === 'text' && !existing.includes(String(v).trim())
        if (hasExisting && combinable) toMerge.push({ id: k, label: field.label, current: existing, proposed: String(v) })
        accepted[k] = result.meta[k]?.confidence !== 'low' && (!hasExisting || combinable)
      })
      setAcceptedKeys(accepted)
      setReplaceKeys({})
      if (toMerge.length) {
        setMergeProgress({ done: 0, total: toMerge.length })
        // If combining fails, Apply falls back to adding the new text after the old
        try { setMerged(await mergeAnswers(toMerge, (done, total) => setMergeProgress({ done, total }))) } catch { /* fallback */ }
        setMergeProgress({ done: toMerge.length, total: toMerge.length })
      }
      setExpandedKeys({})
      // The review shows the images too, so wait for the image search if it's still going
      if (images) { setFinishingImages(true); await images }
      if (library) await library
      setStartedAt(null)
      setStage('review')
    } catch (e) {
      setErrorMsg((e as Error).message ?? 'Scan failed.')
      setStage('error')
    }
  }

  const pickedImage = (kind: 'logo' | 'banner') => pdfImages.find(i => i.id === pick[kind]) ?? null
  const brandingCount = (pickedImage('logo') ? 1 : 0) + (pickedImage('banner') ? 1 : 0)

  const handleApply = async () => {
    if (!extracted) return
    const toApply: Values = {}
    Object.entries(extracted).forEach(([k, v]) => {
      if (k.startsWith('_') || k === 'circles' || !acceptedKeys[k]) return
      toApply[k] = canAddTo(k) && !replaceKeys[k]
        ? merged[k] ?? `${String(currentValues[k]).trimEnd()}\n\n${String(v).trim()}`
        : v
    })
    // Found circles wait in the answers until an admin confirms them in the Circles step
    if (foundList.length) toApply[FOUND_CIRCLES_KEY] = foundList
    if (brandingCount) {
      setApplying(true); setApplyError('')
      try {
        for (const kind of ['logo', 'banner'] as const) {
          const img = pickedImage(kind)
          if (img) await setBrandingImage(kind, img.blob, branding[`${kind}_url`])
        }
        router.refresh()
      } catch (e) {
        setApplying(false)
        setApplyError(`Nothing was applied: an image upload failed (${(e as Error).message}). Try again, or set the images to None.`)
        return
      }
    }
    onApply(toApply); onClose()
  }

  // A render helper, not a component (a component defined here would remount every render)
  const imagePicker = (kind: 'logo' | 'banner', label: string, list: PdfImage[], current: string | null) => (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
        {label}{current && <span style={{ fontWeight: 400, color: 'var(--ink-3)' }}> · you already have one; pick only to replace it</span>}
      </div>
      {list.length === 0 ? (
        <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>No good {kind} candidates in this document.</div>
      ) : (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'stretch' }}>
          {list.map(img => {
            const on = pick[kind] === img.id
            return (
              <button key={img.id} type="button" onClick={() => setPick(p => ({ ...p, [kind]: on ? null : img.id }))}
                title={`${img.width}×${img.height} · page ${img.pages.join(', ')}`}
                style={{ padding: 4, borderRadius: 8, cursor: 'pointer', background: kind === 'logo' ? 'repeating-conic-gradient(var(--bg-2) 0 25%, var(--surface) 0 50%) 0 0 / 12px 12px' : 'var(--surface)',
                  border: `2px solid ${on ? 'var(--accent)' : 'var(--rule)'}`, boxShadow: on ? '0 0 0 2px var(--accent-soft)' : 'none' }}>
                <img src={img.url} alt="" style={{ display: 'block', height: kind === 'logo' ? 56 : 72, width: kind === 'logo' ? 'auto' : 160, maxWidth: 160, objectFit: kind === 'logo' ? 'contain' : 'cover', borderRadius: 4 }} />
                {aiPicked[kind] === img.id && <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--accent)', marginTop: 3 }}><InlineIcon name="spark" />AI pick</div>}
              </button>
            )
          })}
          <button type="button" onClick={() => setPick(p => ({ ...p, [kind]: null }))}
            style={{ padding: '0 12px', borderRadius: 8, cursor: 'pointer', fontSize: 12, color: 'var(--ink-3)', background: 'var(--surface)', border: `2px solid ${pick[kind] === null ? 'var(--accent)' : 'var(--rule)'}` }}>
            None
          </button>
        </div>
      )}
    </div>
  )

  const foundList = (extracted?.circles ?? []) as FoundCircle[]
  const catalog = buildFieldCatalog(scope)
  // Confidence, pages and conflicts from the scan, shown on each proposed answer
  const answerInfo = (key: string) => {
    const m = answerMeta[key]
    if (!m) return null
    const colour = m.confidence === 'high' ? '#15803d' : m.confidence === 'medium' ? '#b45309' : '#b91c1c'
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', marginTop: 6, fontSize: 11 }}>
        <span style={{ fontWeight: 700, color: colour, border: `1px solid ${colour}55`, borderRadius: 20, padding: '0 7px' }}>{m.confidence} confidence</span>
        {m.pages.length > 0 && <span style={{ color: 'var(--ink-3)' }}>{pageUrls.length ? m.pages.slice(0, 6).map(pageLabel).join(', ') : `p. ${m.pages.slice(0, 6).join(', ')}`}</span>}
        {m.why && <span style={{ color: 'var(--ink-3)', fontStyle: 'italic' }}>{m.why}</span>}
        {m.conflict && <span style={{ flexBasis: '100%', color: '#b45309' }}><InlineIcon name="alert" />{m.conflict}</span>}
      </div>
    )
  }

  const fieldMeta = (id: string) => catalog.find(f => f.id === id) ?? { label: id, kind: 'text' as const, step: '', phase: '', help: '' }
  // A written answer that already exists: it can be combined with the new one
  const canAddTo = (id: string) => fieldMeta(id).kind === 'text' && typeof currentValues[id] === 'string' && currentValues[id] !== ''
  const pageLabel = (n: number) => {
    try { const u = new URL(pageUrls[n - 1]); return u.pathname === '/' ? 'home page' : u.pathname } catch { return `p. ${n}` }
  }

  return (
    <div className="modal-bg" onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div className="modal" style={{ position: 'relative', maxWidth: 760, width: '100%', background: 'var(--surface)', borderRadius: 'var(--radius-lg)', padding: 32, maxHeight: '90vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
        <button onClick={onClose} style={{ position: 'absolute', top: 16, right: 16, background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: 'var(--ink-3)' }}>×</button>

        <div style={{ marginBottom: 24, paddingBottom: 16, borderBottom: '1px solid var(--rule)' }}>
          <div style={{ fontFamily: 'var(--mono)', fontSize: 10, letterSpacing: '0.12em', color: 'var(--ink-3)', marginBottom: 6 }}>AI-ASSISTED IMPORT{scope?.step || scope?.circles ? ' · SCOPED' : ''}</div>
          <div style={{ fontFamily: 'var(--display)', fontSize: 28, marginTop: 6 }}>
            {scope?.circles ? 'Find your circles' : scope?.step ? `Fill "${scope.step.title}" ${scope.section ?? 'step'}` : 'Scan an existing document'}
          </div>
          <div style={{ fontSize: 13.5, color: 'var(--ink-2)', marginTop: 8, fontStyle: 'italic' }}>
            {scope?.circles ? "Upload a charter, org chart or handbook and we'll look for the standing groups it describes. You confirm them before anything is saved."
              : scope?.step ? "Upload a document or give your website and we'll pre-fill just this section." : "Have a website, vision deck, charter, or feasibility study? Give us the link or drop it in and we'll pre-fill what we can. Answers you already have are kept: the AI combines them with what it finds."}
          </div>
        </div>

        {stage === 'upload' && (
          <div>
            <div style={{ marginBottom: 14 }}>
              <DocumentKindPicker value={docKind} onChange={setDocKind} />
            </div>
            <FileDropzone onFile={handleFile} fileName={fileName} disabled={!docKind} />
            {!scope?.circles && (
              <div style={{ marginTop: 20 }}>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6, color: 'var(--ink-2)' }}>Or scan your website</div>
                <form style={{ display: 'flex', gap: 8 }} onSubmit={e => { e.preventDefault(); handleSite() }}>
                  <input className="input" type="url" inputMode="url" placeholder="https://your-community.org" value={siteUrl}
                    onChange={e => setSiteUrl(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
                  <button className="btn" type="submit" disabled={!docKind || !siteUrl.trim()}>Scan site →</button>
                </form>
                <div style={{ fontSize: 11.5, color: 'var(--ink-3)', marginTop: 4 }}>
                  We read every page of the site (up to {SITE_MAX_PAGES}), and add the text to the library.
                </div>
              </div>
            )}
            <div style={{ marginTop: 20 }}>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6, color: 'var(--ink-2)' }}>Or paste document text</div>
              <textarea className="textarea" rows={8} placeholder="Paste your project charter, vision document, business plan, meeting notes…" value={docText} onChange={e => setDocText(e.target.value)} style={{ width: '100%', resize: 'vertical' }} />
              {docText && (
                <div style={{ fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--ink-3)', marginTop: 4, letterSpacing: '0.08em' }}>
                  {docText.length.toLocaleString()} CHARS
                  {docText.length > 150000 ? ` · read in ${Math.ceil(docText.length / 150000)} parts` : ' · read in one pass'}
                </div>
              )}
            </div>
            <div className="card" style={{ marginTop: 18, fontSize: 12.5, lineHeight: 1.5, background: 'var(--bg-2)', padding: 16, borderRadius: 'var(--radius)' }}>
              <strong style={{ fontFamily: 'var(--display)', fontSize: 14 }}>How it works.</strong> MiniMax M3 reads the whole document and collects quotes for each Blueprint question, then writes each answer from all the quotes, with how sure it is and the pages it used. You review and accept what&rsquo;s good — nothing is applied without your sign-off, and where you already have an answer the AI writes one answer combining both, unless you choose otherwise. Works with websites and PDF, .txt and .md files; PDFs give page references. Every document is saved in the library (Setup › Documents).
            </div>
            <div className="nav-row" style={{ display: 'flex', justifyContent: 'space-between', marginTop: 24 }}>
              <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
              <button className="btn btn-primary" disabled={!docText.trim() || !docKind}
                onClick={() => { setStartedAt(Date.now()); setLibraryStatus(''); setFromSite(false); setPageUrls([]); handleScan(docText, null, docKind ? saveToLibrary(docText, 'Pasted text.txt', docKind) : null) }}>
                Scan with AI →
              </button>
            </div>
          </div>
        )}

        {(stage === 'extracting' || stage === 'scanning') && (() => {
          // One checklist for the whole import, so people can see what's happening and that it's moving
          const p = scanProgress
          const PHASES = ['Spark', 'Prove', 'Build', 'Live']
          const phaseLine = (finished: string[]) => PHASES.map(ph => (finished.some(f => f.startsWith(ph)) ? `${ph} ✓` : ph)).join(' · ')
          type Status = 'done' | 'active' | 'pending'
          const rows: { status: Status; title: string; detail: string }[] = [
            {
              status: stage === 'extracting' ? 'active' : 'done',
              title: fromSite ? 'Reading the website' : fileName.toLowerCase().endsWith('.pdf') ? 'Reading the PDF' : 'Reading the document',
              detail: stage === 'extracting'
                ? (fromSite ? (pdfProgress.total ? `Read ${pdfProgress.current} pages${siteTried > pdfProgress.current ? ` (tried ${siteTried})` : ''} of ${pdfProgress.total} found so far · stops by itself within 5 minutes` : 'Opening the site and finding its pages…') : pdfProgress.total ? `Page ${pdfProgress.current} of ${pdfProgress.total}` : 'Opening the file…')
                : `${docText.length.toLocaleString()} characters${pdfProgress.total ? ` from ${pdfProgress.total} pages` : ''}`,
            },
            {
              status: stage === 'extracting' ? 'pending' : !p || p.step === 'quotes' ? (p && p.done === p.total ? 'done' : 'active') : 'done',
              title: 'Finding what the document says about each question',
              detail: !p ? (stage === 'scanning' ? 'Starting…' : '') : `${phaseLine(p.step === 'quotes' ? p.finished : PHASES)}${p.step === 'quotes' && p.found ? ` · evidence for ${p.found} questions so far` : ''}`,
            },
            {
              status: p?.step === 'answers' ? (p.done === p.total ? 'done' : 'active') : 'pending',
              title: 'Writing your answers',
              detail: p?.step === 'answers' ? `${phaseLine(p.finished)}${p.found ? ` · ${p.found} answers so far` : ''}` : 'One answer per question, with pages and how sure we are',
            },
          ]
          if (libraryStatus) rows.push({
            status: libraryStatus === 'saving' ? 'active' : 'done',
            title: `Adding it to the library (${docKind === 'leads' ? 'sensitive' : 'shareable'})`,
            detail: libraryStatus === 'saving' ? 'So the portal assistant can answer questions from it'
              : libraryStatus === 'saved' ? 'Added: Ask the assistant about it any time' : libraryStatus,
          })
          if (mergeProgress) rows.push({
            status: mergeProgress.done < mergeProgress.total ? 'active' : 'done',
            title: 'Combining with the answers you already have',
            detail: `${mergeProgress.done} of ${mergeProgress.total} questions: one answer from both, nothing lost`,
          })
          if (lookingForImages || finishingImages) rows.push({
            status: lookingForImages ? 'active' : 'done',
            title: 'Looking for your logo and banner',
            detail: lookingForImages ? imageStatus : 'Done',
          })
          const secs = startedAt ? Math.max(0, Math.round((now - startedAt) / 1000)) : 0
          const icon = (st: Status) => st === 'done' ? '✓' : st === 'active' ? '◐' : '○'
          return (
            <div style={{ padding: '8px 0 4px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 }}>
                <div style={{ fontFamily: 'var(--display)', fontSize: 20 }}>Importing {fileName || 'your text'}</div>
                <div style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--ink-3)' }}>{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</div>
              </div>
              {rows.map(r => (
                <div key={r.title} style={{ display: 'flex', gap: 12, padding: '10px 0', borderTop: '1px solid var(--rule-soft)', opacity: r.status === 'pending' ? 0.55 : 1 }}>
                  <span style={{ width: 20, textAlign: 'center', fontSize: 15, color: r.status === 'done' ? 'var(--accent)' : 'var(--ink-2)', animation: r.status === 'active' ? 'pulse 1.2s infinite' : undefined }}>{icon(r.status)}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: r.status === 'active' ? 700 : 500 }}>{r.title}</div>
                    {r.detail && <div style={{ fontSize: 12, color: 'var(--ink-3)', marginTop: 2 }}>{r.detail}</div>}
                  </div>
                  {r.title === 'Reading the website' && stage === 'extracting' && pdfProgress.current > 1 && (
                    <button className="btn btn-ghost" style={{ fontSize: 11, padding: '2px 8px', alignSelf: 'center' }} onClick={() => { stopSite.current = true }}>Stop here</button>
                  )}
                  {r.title === 'Looking for your logo and banner' && lookingForImages && (
                    <button className="btn btn-ghost" style={{ fontSize: 11, padding: '2px 8px', alignSelf: 'center' }} onClick={() => { stopImages.current = true }}>Skip</button>
                  )}
                </div>
              ))}
              <div style={{ fontSize: 12, color: 'var(--ink-3)', marginTop: 12, lineHeight: 1.5 }}>
                {secs < 150 ? 'This usually takes 1 to 3 minutes for a long document. You can keep this window open while it works.'
                  : 'Still working: big, detailed documents take longer. Nothing is saved until you review the answers.'}
              </div>
            </div>
          )
        })()}

        {stage === 'review' && extracted && (
          <div>
            <div className="card" style={{ background: 'var(--bg-2)', marginBottom: 20, padding: 16, borderRadius: 'var(--radius)' }}>
              <div style={{ fontFamily: 'var(--mono)', fontSize: 10, letterSpacing: '0.1em', color: 'var(--ink-3)', marginBottom: 6 }}>DOCUMENT SUMMARY</div>
              <div style={{ fontFamily: 'var(--display)', fontSize: 16, fontStyle: 'italic', color: 'var(--ink-2)' }}>{(extracted._summary as string) || 'No summary available.'}</div>
              <div style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--ink-3)', marginTop: 12, letterSpacing: '0.1em' }}>
                {Object.keys(extracted).filter(k => !k.startsWith('_') && k !== 'circles').length} FIELDS POPULATED
                {scope?.circles ? '' : ` · ${foundList.length} CIRCLE${foundList.length === 1 ? '' : 'S'} FOUND`} · REVIEW BELOW
              </div>
              {fromSite && siteCapped && (
                <div style={{ marginTop: 10, fontSize: 12, color: 'var(--rv-neutral, #f59e0b)', background: 'var(--rv-neutral-bg, #f59e0b15)', border: '1px solid var(--rv-neutral-line, #f59e0b40)', borderRadius: 'var(--radius)', padding: '6px 10px' }}>
                  <InlineIcon name="alert" />Big site: we read {pageUrls.length} pages (the most useful first) and stopped there, to keep the scan to a few minutes. Import a document for anything it missed.
                </div>
              )}
              {wasTruncated && (
                <div style={{ marginTop: 10, fontSize: 12, color: 'var(--rv-neutral, #f59e0b)', background: 'var(--rv-neutral-bg, #f59e0b15)', border: '1px solid var(--rv-neutral-line, #f59e0b40)', borderRadius: 'var(--radius)', padding: '6px 10px' }}>
                  <InlineIcon name="alert" />Large document — read the first 1,200,000 characters (about 400 pages). If key content comes later, import the rest separately.
                </div>
              )}
              {failedParts > 0 && (
                <div style={{ marginTop: 10, fontSize: 12, color: 'var(--rv-neutral, #f59e0b)', background: 'var(--rv-neutral-bg, #f59e0b15)', border: '1px solid var(--rv-neutral-line, #f59e0b40)', borderRadius: 'var(--radius)', padding: '6px 10px' }}>
                  <InlineIcon name="alert" />{failedParts} part{failedParts === 1 ? '' : 's'} of the scan didn&rsquo;t come back, so some answers may be missing. You can run the import again later; it only proposes, nothing is overwritten.
                </div>
              )}
              {gaps.length > 0 && (
                <details style={{ marginTop: 10, fontSize: 12, color: 'var(--ink-2)' }}>
                  <summary style={{ cursor: 'pointer' }}>{gaps.length} question{gaps.length === 1 ? '' : 's'} the document doesn&rsquo;t cover (still to write)</summary>
                  <ul style={{ margin: '6px 0 0', paddingLeft: 18, lineHeight: 1.6 }}>
                    {gaps.map(id => { const m = fieldMeta(id); return <li key={id}><span style={{ color: 'var(--ink-3)' }}>{m.step}:</span> {m.label}</li> })}
                  </ul>
                </details>
              )}
            </div>

            {canSetBranding && !scope && pdfImages.length > 0 && (
              <div style={{ marginBottom: 20, padding: '12px 14px', border: '1px solid var(--rule)', borderRadius: 'var(--radius)' }}>
                <div style={{ fontFamily: 'var(--display)', fontSize: 16, marginBottom: 4 }}>Logo &amp; banner from your document</div>
                <div style={{ fontSize: 12, color: 'var(--ink-3)', marginBottom: 12 }}>
                  Found {pdfImages.length} image{pdfImages.length === 1 ? '' : 's'}. {aiPicked.logo || aiPicked.banner ? 'The AI looked at them and its picks are marked “AI pick”.' : 'Our best guesses are marked.'} Click to change, or choose None. They&rsquo;re saved with your answers and can be changed later in Look &amp; feel.
                </div>
                {imagePicker('logo', 'Logo', suggestions.logos, branding.logo_url)}
                {imagePicker('banner', 'Banner image', suggestions.banners, branding.banner_url)}
              </div>
            )}

            {(scope?.circles || foundList.length > 0) && (
              <div style={{ marginBottom: 20, padding: '12px 14px', border: '1px solid var(--rule)', borderRadius: 'var(--radius)' }}>
                <div style={{ fontFamily: 'var(--display)', fontSize: 16, marginBottom: 6 }}>Circles found: {foundList.length}</div>
                {foundList.length > 0 ? (
                  <>
                    <ul style={{ margin: '0 0 6px', paddingLeft: 18, fontSize: 12.5, lineHeight: 1.6, color: 'var(--ink-2)' }}>
                      {foundList.map(c => <li key={c.name}><strong>{c.name}</strong>{c.purpose ? ` — ${c.purpose}` : ''}</li>)}
                    </ul>
                    <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>Nothing is saved yet. You&rsquo;ll confirm, rename or remove them in the Circles step.</div>
                  </>
                ) : (
                  <div style={{ fontSize: 12.5, color: 'var(--ink-3)' }}>This document doesn&rsquo;t describe any standing groups. You can add circles by hand in the Circles step.</div>
                )}
              </div>
            )}

            {!scope?.circles && <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
              <div style={{ fontFamily: 'var(--display)', fontSize: 18 }}>Proposed answers</div>
              <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{Object.values(acceptedKeys).filter(Boolean).length} will apply</div>
            </div>

            <div style={{ maxHeight: 420, overflowY: 'auto', marginBottom: 20, paddingRight: 4 }}>
              {Object.entries(extracted).filter(([k]) => !k.startsWith('_') && k !== 'project_name' && k !== 'circles').map(([key, val]) => {
                const meta = fieldMeta(key)
                const accepted = acceptedKeys[key]
                const existingVal = currentValues[key]
                const conflict = existingVal != null && existingVal !== ''
                const expanded = expandedKeys[key] ?? false

                const renderVal = (v: unknown) =>
                  meta.kind === 'slider' ? `${v}/10`
                  : meta.kind === 'check' ? (v ? 'Yes' : 'No')
                  : String(v)

                if (conflict) {
                  // Conflict card — expandable comparison
                  return (
                    <div key={key} style={{ marginBottom: 8, border: '1px solid #f59e0b60', borderLeft: '3px solid #f59e0b', borderRadius: 4, overflow: 'hidden', background: 'var(--bg-2)' }}>
                      {/* Header row — click to expand */}
                      <button onClick={() => setExpandedKeys(e => ({ ...e, [key]: !e[key] }))}
                        style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '10px 12px', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left' }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontFamily: 'var(--mono)', fontSize: 9, color: '#f59e0b', letterSpacing: '0.1em', marginBottom: 2 }}>
                            {meta.step.toUpperCase()} · HAS EXISTING ANSWER
                          </div>
                          <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink)' }}>{meta.label}</div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                          <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase',
                            color: accepted ? 'var(--accent)' : 'var(--ink-4)',
                            background: accepted ? 'var(--accent-soft)' : 'var(--bg-2)',
                            border: `1px solid ${accepted ? 'var(--accent)' : 'var(--rule)'}`,
                            padding: '2px 8px', borderRadius: 20 }}>
                            {!accepted ? 'Keep current' : canAddTo(key) && !replaceKeys[key] ? 'Combine' : 'Use new'}
                          </span>
                          <span style={{ fontSize: 12, color: 'var(--ink-4)', transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform 150ms' }}>▾</span>
                        </div>
                      </button>

                      {/* Expanded comparison */}
                      {expanded && (
                        <div style={{ borderTop: '1px solid var(--rule)', padding: '12px 12px 14px' }}>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
                            <div style={{ background: 'var(--surface)', border: '1px solid var(--rule)', borderRadius: 'var(--radius)', padding: '10px 12px' }}>
                              <div style={{ fontFamily: 'var(--mono)', fontSize: 9, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--ink-4)', marginBottom: 6 }}>Current answer</div>
                              <div style={{ fontSize: 12.5, color: 'var(--ink-2)', lineHeight: 1.5 }}>{renderVal(existingVal)}</div>
                            </div>
                            <div style={{ background: 'var(--surface)', border: '1px solid var(--rule)', borderRadius: 'var(--radius)', padding: '10px 12px' }}>
                              <div style={{ fontFamily: 'var(--mono)', fontSize: 9, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--ink-4)', marginBottom: 6 }}>AI proposed</div>
                              <div style={{ fontSize: 12.5, color: 'var(--ink-2)', lineHeight: 1.5 }}>{renderVal(val)}</div>
                              {answerInfo(key)}
                            </div>
                          </div>
                          {canAddTo(key) && (
                            <div style={{ background: 'var(--surface)', border: '1px solid var(--accent)', borderRadius: 'var(--radius)', padding: '10px 12px', marginBottom: 12 }}>
                              <div style={{ fontFamily: 'var(--mono)', fontSize: 9, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--accent)', marginBottom: 6 }}>
                                {merged[key] ? 'Combined by AI' : 'Combined (new text added after yours)'}
                              </div>
                              <div style={{ fontSize: 12.5, color: 'var(--ink-2)', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                                {merged[key] ?? `${String(existingVal).trimEnd()}\n\n${String(val).trim()}`}
                              </div>
                            </div>
                          )}
                          <div style={{ display: 'flex', gap: 8 }}>
                            {(() => {
                              const adding = accepted && canAddTo(key) && !replaceKeys[key]
                              const replacing = accepted && !adding
                              const choice = (on: boolean, strong: boolean) => ({ flex: 1, padding: '7px 0', fontSize: 12, fontWeight: 600, borderRadius: 'var(--radius)', cursor: 'pointer',
                                border: `1.5px solid ${on ? (strong ? 'var(--accent)' : 'var(--ink)') : 'var(--rule)'}`, background: on ? (strong ? 'var(--accent)' : 'var(--ink)') : 'var(--surface)', color: on ? (strong ? '#fff' : 'var(--bg)') : 'var(--ink-3)' })
                              return <>
                                <button onClick={() => setAcceptedKeys(a => ({ ...a, [key]: false }))} style={choice(!accepted, false)}>Keep current</button>
                                {canAddTo(key) && (
                                  <button onClick={() => { setAcceptedKeys(a => ({ ...a, [key]: true })); setReplaceKeys(r => ({ ...r, [key]: false })) }} style={choice(adding, true)}>Combine</button>
                                )}
                                <button onClick={() => { setAcceptedKeys(a => ({ ...a, [key]: true })); setReplaceKeys(r => ({ ...r, [key]: true })) }} style={choice(replacing, true)}>Replace it</button>
                              </>
                            })()}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                }

                // No conflict — simple accept/reject card
                return (
                  <div key={key} style={{ padding: 12, marginBottom: 8, background: accepted ? 'var(--accent-soft)' : 'var(--bg-2)', border: `1px solid ${accepted ? 'var(--accent)' : 'var(--rule-soft)'}`, borderRadius: 4, cursor: 'pointer', opacity: accepted ? 1 : 0.6 }}
                    onClick={() => setAcceptedKeys(a => ({ ...a, [key]: !a[key] }))}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                      <div style={{ width: 16, height: 16, marginTop: 2, background: accepted ? 'var(--accent)' : 'var(--surface)', border: `1.5px solid ${accepted ? 'var(--accent)' : 'var(--rule)'}`, borderRadius: 3, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {accepted && <span style={{ color: '#fff', fontSize: 10, lineHeight: 1 }}>✓</span>}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontFamily: 'var(--mono)', fontSize: 9.5, color: 'var(--ink-3)', letterSpacing: '0.1em', marginBottom: 3 }}>{meta.step.toUpperCase()}</div>
                        <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>{meta.label}</div>
                        <div style={{ fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.45 }}>{renderVal(val)}</div>
                        {answerInfo(key)}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
            </>}

            {applyError && (
              <div style={{ fontSize: 13, color: 'var(--rv-bad, #b91c1c)', background: 'var(--rv-bad-bg, #b91c1c12)', border: '1px solid var(--rv-bad-line, #b91c1c40)', borderRadius: 'var(--radius)', padding: '8px 12px', marginBottom: 12 }}>{applyError}</div>
            )}

            <div className="nav-row" style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
              <button className="btn btn-ghost" onClick={() => setStage('upload')}>← Back</button>
              <div style={{ display: 'flex', gap: 8 }}>
                {!scope?.circles && <button className="btn" onClick={() => {
                  const allNew = !Object.entries(acceptedKeys).every(([k, v]) => v || (currentValues[k] != null && currentValues[k] !== ''))
                  const all: Record<string, boolean> = {}
                  Object.keys(extracted).forEach(k => { if (!k.startsWith('_') && k !== 'circles') all[k] = allNew })
                  setAcceptedKeys(all)
                }}>Toggle all</button>}
                <button className="btn btn-primary" onClick={handleApply} disabled={applying}>
                  {scope?.circles ? (foundList.length ? 'Review in Circles step →' : 'Close')
                    : applying ? 'Saving…'
                    : `Apply ${Object.values(acceptedKeys).filter(Boolean).length} answers${brandingCount ? ` + ${plural(brandingCount, 'image')}` : ''} →`}
                </button>
              </div>
            </div>
          </div>
        )}

        {stage === 'error' && (
          <div>
            <div className="card" style={{ padding: 24, background: 'var(--warn-soft)', borderRadius: 'var(--radius)' }}>
              <div style={{ fontFamily: 'var(--display)', fontSize: 22, marginBottom: 8 }}>
                {errorMsg.includes('504') || errorMsg.includes('rate limit') ? "We're working on our scanning process" : 'Something went wrong'}
              </div>
              <div style={{ fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.55 }}>
                {errorMsg.includes('504') || errorMsg.includes('rate limit')
                  ? "We're working on our scanning process, thanks for the patience. Try again later please."
                  : errorMsg}
              </div>
            </div>
            <div className="nav-row" style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
              <button className="btn btn-ghost" onClick={onClose}>Close</button>
              <button className="btn btn-primary" onClick={() => setStage('upload')}>Try again</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
