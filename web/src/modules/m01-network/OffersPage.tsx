'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/core/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { Button } from '@/core/components/ui/button'
import { Input } from '@/core/components/ui/input'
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
  'Permaculture','Construction','Healing','Education',
  'Technology','Art','Music','Food','Childcare',
  'Legal','Finance','Consulting','Other',
]

const COMPENSATION = [
  { value: 'Free',        label: 'Free' },
  { value: 'Donation',    label: 'Donation-based' },
  { value: 'Fixed Price', label: 'Fixed Price' },
  { value: 'Hourly',      label: 'Hourly Rate' },
  { value: 'Barter',      label: 'Barter / Trade' },
  { value: 'Other',       label: 'Other' },
]

interface Offer {
  id: string; title: string; description: string | null
  category: string | null; compensation_model: string | null; price: string | null
  is_active: boolean; created_at: string
}

export default function OffersPage() {
  const supabase = createClient()
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [offers, setOffers] = useState<Offer[]>([])
  const [userId, setUserId] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Offer | null>(null)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('')
  const [compensation, setCompensation] = useState('Other')
  const [price, setPrice] = useState('')

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/auth/login'); return }
      setUserId(user.id)
      const { data } = await supabase.from('user_offers').select('*').eq('user_id', user.id).order('created_at', { ascending: false })
      setOffers(data ?? [])
      setLoading(false)
    }
    load()
  }, [])

  function openNew() {
    setEditing(null); setTitle(''); setDescription(''); setCategory(''); setCompensation('Other'); setPrice('')
    setDialogOpen(true)
  }
  function openEdit(o: Offer) {
    setEditing(o); setTitle(o.title); setDescription(o.description ?? ''); setCategory(o.category ?? '')
    setCompensation(o.compensation_model ?? 'Other'); setPrice(o.price ?? '')
    setDialogOpen(true)
  }

  async function handleSave() {
    if (!userId || !title.trim()) return
    setSaving(true)
    const payload = {
      user_id: userId, title, description: description || null,
      category: category || null, compensation_model: compensation, price: price || null, is_active: true,
    }
    if (editing) {
      const { data } = await supabase.from('user_offers').update(payload).eq('id', editing.id).select().single()
      setOffers(prev => prev.map(o => o.id === editing.id ? data! : o))
    } else {
      const { data } = await supabase.from('user_offers').insert(payload).select().single()
      setOffers(prev => [data!, ...prev])
    }
    setSaving(false); setDialogOpen(false)
  }

  async function handleDelete(id: string) {
    setDeletingId(id)
    await supabase.from('user_offers').delete().eq('id', id)
    setOffers(prev => prev.filter(o => o.id !== id))
    setDeletingId(null)
  }

  const form = (
  <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{editing ? 'Edit offer' : 'New offer'}</DialogTitle>
        <DialogDescription>Share a service, skill, or resource with the community.</DialogDescription>
      </DialogHeader>
      <div className="space-y-4 mt-2">
        <div className="space-y-2">
          <Label>Title *</Label>
          <Input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g., Permaculture Design Consultation" />
        </div>
        <div className="space-y-2">
          <Label>Description</Label>
          <Textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Describe what you offer..." />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Category</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
              <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Compensation</Label>
            <Select value={compensation} onValueChange={setCompensation}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{COMPENSATION.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        {(compensation === 'Fixed Price' || compensation === 'Hourly') && (
          <div className="space-y-2">
            <Label>Price</Label>
            <Input value={price} onChange={e => setPrice(e.target.value)} placeholder="e.g., $50/hour" />
          </div>
        )}
        <div className="flex gap-2 pt-2">
          <Button onClick={handleSave} disabled={saving || !title.trim()} className="flex-1">
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {editing ? 'Save' : 'Add offer'}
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
      <PageHeader eyebrow="Members" title="My offers"
        subtitle={offers.length ? <><b>{offers.length} {offers.length === 1 ? 'offer' : 'offers'}</b> on your profile: skills, services and things you can share.</> : 'Skills, services and things you can share with the community.'}
        actions={offers.length > 0 && <V4Button icon="plus" onClick={openNew}>Add offer</V4Button>} />
      <MembersViews signedIn={true} className="mbv--page" />
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>{form}</Dialog>
      {offers.length === 0 ? (
        <div className="v4-empty">
          <span className="v4-empty__art"><V4Icon name="gift" size={30} /></span>
          <b>No offers yet</b>
          <p>Share a skill, a service or something you can lend. It shows on your profile and on Members.</p>
          <V4Button icon="plus" onClick={openNew}>Add your first offer</V4Button>
        </div>
      ) : (
        <div className="mb4-mine">
          {offers.map(o => (
            <div key={o.id} className="mb4-mine__card">
              <div className="mb4-mine__head">
                <IconTile name="gift" tone="green" />
                <b>{o.title}</b>
                <span className="mb4-mine__acts">
                  <button type="button" onClick={() => openEdit(o)} aria-label="Edit"><V4Icon name="pencil" size={15} /></button>
                  <button type="button" onClick={() => handleDelete(o.id)} disabled={deletingId === o.id} aria-label="Delete"><V4Icon name="trash" size={15} /></button>
                </span>
              </div>
              {o.description && <p>{o.description}</p>}
              {(o.category || o.compensation_model || o.price) && (
                <div className="mb4-mine__tags">
                  {o.category && <Tag>{o.category}</Tag>}
                  {o.compensation_model && <Tag>{o.compensation_model}</Tag>}
                  {o.price && <b>{o.price}</b>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
