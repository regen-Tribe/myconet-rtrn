/**
 * The booker's photo (booking, step 7; Sonia, 28 Nov: "add an option to add a photo"). Sent as a small JPEG or WebP the
 * browser already squared and shrank (about 800px); checked here again (type, size and the file's own first bytes),
 * then kept privately with the stay (the stay-photos bucket, the team reads by signed link), or, for someone signed in
 * without a profile photo, as their avatar. Migration 20270114000100_stay_photos.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

const MAX = 1_500_000

/** A data URL from the wizard → the image's bytes and type, or why not */
export function readPhoto(v: unknown): { ok: true; bytes: Uint8Array; type: 'image/jpeg' | 'image/webp' } | { ok: false; error: string } | null {
  if (typeof v !== 'string' || !v) return null
  const m = /^data:(image\/(?:jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(v)
  if (!m) return { ok: false, error: 'The photo needs to be a JPEG or WebP image.' }
  const bytes = Uint8Array.from(Buffer.from(m[2], 'base64'))
  if (bytes.length > MAX) return { ok: false, error: 'The photo is too big. Try another one.' }
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  const webp = String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
  if ((m[1] === 'image/jpeg' && !jpeg) || (m[1] === 'image/webp' && !webp)) return { ok: false, error: 'That photo could not be read. Try another one.' }
  return { ok: true, bytes, type: m[1] as 'image/jpeg' | 'image/webp' }
}

/** Keep it with the stay (private); returns the path, or null when it couldn't be kept (the request still goes through) */
export async function keepStayPhoto(service: SupabaseClient, stayId: string, personId: string, p: { bytes: Uint8Array; type: string }): Promise<string | null> {
  const path = `${stayId}/${personId}.${p.type === 'image/webp' ? 'webp' : 'jpg'}`
  const { error } = await service.storage.from('stay-photos').upload(path, p.bytes, { contentType: p.type, upsert: true })
  if (error) { console.error('stay photo', error.message); return null }
  const { error: e2 } = await service.from('stay_people').update({ photo_path: path }).eq('id', personId)
  if (e2) { console.error('stay photo path', e2.message); return null }
  return path
}

/** As someone's profile photo (the avatars bucket and avatar_url, as Edit profile does) */
export async function setAvatar(service: SupabaseClient, userId: string, p: { bytes: Uint8Array; type: string }): Promise<boolean> {
  const path = `${userId}/avatar.jpg`
  const { error } = await service.storage.from('avatars').upload(path, p.bytes, { contentType: p.type, upsert: true })
  if (error) { console.error('avatar', error.message); return false }
  const { data: { publicUrl } } = service.storage.from('avatars').getPublicUrl(path)
  const { error: e2 } = await service.from('user_profiles').update({ avatar_url: `${publicUrl}?v=${Date.now()}` }).eq('id', userId)
  return !e2
}

/**
 * Signed links (an hour) to the photos of these people, for the team's screens. Read on its own so the screens still
 * work before the migration is applied (no column: no photos)
 */
export async function photoLinks(supabase: SupabaseClient, personIds: string[]): Promise<Record<string, string>> {
  if (!personIds.length) return {}
  const { data, error } = await supabase.from('stay_people').select('id, photo_path').in('id', personIds).not('photo_path', 'is', null)
  if (error || !data?.length) return {}
  const rows = data as { id: string; photo_path: string }[]
  const { data: signed } = await supabase.storage.from('stay-photos').createSignedUrls(rows.map(r => r.photo_path), 3600)
  const out: Record<string, string> = {}
  rows.forEach((r, i) => { const u = signed?.[i]?.signedUrl; if (u) out[r.id] = u })
  return out
}
