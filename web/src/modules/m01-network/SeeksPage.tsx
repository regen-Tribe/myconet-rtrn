'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/core/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { Button } from '@/core/components/ui/button'
import { Textarea } from '@/core/components/ui/textarea'
import { Label } from '@/core/components/ui/label'
import { Skeleton } from '@/core/components/ui/skeleton'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/core/components/ui/dialog'
import {
  Select, SelectContent, SelectItem,
  SelectTrigger, SelectValue,
} from '@/core/components/ui/select'
import { Loader2 } from '@/core/components/v4/lucide-compat'
import MembersViews from './MembersViews'
import { Button as V4Button, Icon as V4Icon, IconTile, PageHeader, Tag } from '@/core/components/v4'
import './members-v4.css'

const CATEGORIES = [
  'Housing','Transport','Skills','Resources','Community',
  'Mentorship','Funding','Land','Tools','Knowledge','Other',
]

const URGENCY_OPTIONS = [
  { value: 'low',    label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high',   label: 'High' },
  { value: 'urgent', label: 'Urgent' },
]

interface Request {
  id: string; request_text: string; category: string | null
  urgency: string | null; is_active: boolean; created_at: string
}

export default function SeeksPage() {
  const supabase = createClient()
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [requests, setRequests] = useState<Request[]>([])
  const [userId, setUserId] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Request | null>(null)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const [requestText, setRequestText] = useState('')
  const [category, setCategory] = useState('Other')
  const [urgency, setUrgency] = useState('normal')

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/auth/login'); return }
      setUserId(user.id)
      const { data } = await supabase.from('user_requests').select('*').eq('user_id', user.id).order('created_at', { ascending: false })
      setRequests(data ?? [])
      setLoading(false)
    }
    load()
  }, [])

  function openNew() {
    setEditing(null); setRequestText(''); setCategory('Other'); setUrgency('normal')
    setDialogOpen(true)
  }
  function openEdit(r: Request) {
    setEditing(r); setRequestText(r.request_text); setCategory(r.category ?? 'Other'); setUrgency(r.urgency ?? 'normal')
    setDialogOpen(true)
  }

  async function handleSave() {
    if (!userId || !requestText.trim()) return
    setSaving(true)
    const payload = { user_id: userId, request_text: requestText.trim(), category, urgency, is_active: true }
    if (editing) {
      const { data } = await supabase.from('user_requests').update(payload).eq('id', editing.id).select().single()
      setRequests(prev => prev.map(r => r.id === editing.id ? data! : r))
    } else {
      const { data } = await supabase.from('user_requests').insert(payload).select().single()
      setRequests(prev => [data!, ...prev])
    }
    setSaving(false); setDialogOpen(false)
  }

  async function handleDelete(id: string) {
    setDeletingId(id)
    await supabase.from('user_requests').delete().eq('id', id)
    setRequests(prev => prev.filter(r => r.id !== id))
    setDeletingId(null)
  }

  const form = (
  <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{editing ? 'Edit request' : 'New request'}</DialogTitle>
        <DialogDescription>Tell the community what you need or are looking for.</DialogDescription>
      </DialogHeader>
      <div className="space-y-4 mt-2">
        <div className="space-y-2">
          <Label>What do you need? *</Label>
          <Textarea value={requestText} onChange={e => setRequestText(e.target.value)}
            placeholder="e.g., Looking for land to co-steward in the Pacific Northwest..." className="min-h-[100px]" />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Category</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Urgency</Label>
            <Select value={urgency} onValueChange={setUrgency}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{URGENCY_OPTIONS.map(u => <SelectItem key={u.value} value={u.value}>{u.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex gap-2 pt-2">
          <Button onClick={handleSave} disabled={saving || !requestText.trim()} className="flex-1">
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {editing ? 'Save' : 'Add request'}
          </Button>
          <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
        </div>
      </div>
    </DialogContent>
  )

  if (loading) return (
    <div style={{ maxWidth: 880, margin: '0 auto', padding: '28px 28px 80px', display: 'flex', flexDirection: 'column', gap: 12 }}>
      {[1,2,3].map(i => <Skeleton key={i} className="h-24 rounded-xl" />)}
    </div>
  )

  // The v4 look: same list, form and actions, in the shared building blocks
  return (
    <div className="v4-page">
      <PageHeader eyebrow="Members" title="My requests"
        subtitle={requests.length ? <><b>{requests.length} {requests.length === 1 ? 'request' : 'requests'}</b> on your profile: help, things and people you’re looking for.</> : 'Help, things and people you’re looking for.'}
        actions={requests.length > 0 && <V4Button icon="plus" onClick={openNew}>Add request</V4Button>} />
      <MembersViews signedIn={true} className="mbv--page" />
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>{form}</Dialog>
      {requests.length === 0 ? (
        <div className="v4-empty">
          <span className="v4-empty__art"><V4Icon name="hand" size={30} /></span>
          <b>No requests yet</b>
          <p>Tell the community what you need. It shows on your profile and on Members.</p>
          <V4Button icon="plus" onClick={openNew}>Add your first request</V4Button>
        </div>
      ) : (
        <div className="mb4-mine">
          {requests.map(r => (
            <div key={r.id} className={`mb4-mine__card${r.urgency === 'urgent' || r.urgency === 'high' ? ' mb4-mine__card--soon' : ''}`}>
              <div className="mb4-mine__head">
                <IconTile name="hand" tone="yellow" />
                <b>{r.request_text}</b>
                <span className="mb4-mine__acts">
                  <button type="button" onClick={() => openEdit(r)} aria-label="Edit"><V4Icon name="pencil" size={15} /></button>
                  <button type="button" onClick={() => handleDelete(r.id)} disabled={deletingId === r.id} aria-label="Delete"><V4Icon name="trash" size={15} /></button>
                </span>
              </div>
              {(r.category || r.urgency) && (
                <div className="mb4-mine__tags">
                  {r.category && <Tag>{r.category}</Tag>}
                  {r.urgency && r.urgency !== 'normal' && <span className={`mb4-urg mb4-urg--${r.urgency}`}>{r.urgency === 'urgent' ? 'Urgent' : r.urgency === 'high' ? 'Soon' : 'No rush'}</span>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
