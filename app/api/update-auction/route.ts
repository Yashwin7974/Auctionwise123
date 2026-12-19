import { timingSafeEqual } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

function isAuthorized(secret: string | null): boolean {
  const expected = process.env.SEED_SECRET
  if (!expected || !secret) return false
  const a = Buffer.from(secret)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

function isValidImageUrl(url: string): boolean {
  if (url.startsWith('/')) return !url.startsWith('//')
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

// One-time utility: update a specific auction's images by title match
export async function POST(req: NextRequest) {
  if (!isAuthorized(req.headers.get('x-seed-secret'))) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  try {
    let body: unknown
    try {
      body = await req.json()
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
    }
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
    }

    const { titleContains, images } = body as { titleContains?: unknown; images?: unknown }
    const needle = typeof titleContains === 'string' ? titleContains.trim().toLowerCase() : ''

    if (!needle) {
      return NextResponse.json({ error: 'Missing titleContains' }, { status: 400 })
    }
    if (!Array.isArray(images)) {
      return NextResponse.json({ error: 'Images must be an array of URLs' }, { status: 400 })
    }
    const cleanImages = images
      .filter((img): img is string => typeof img === 'string')
      .map(img => img.trim())
      .filter(Boolean)

    if (cleanImages.length === 0 || !cleanImages.every(isValidImageUrl)) {
      return NextResponse.json({ error: 'Provide at least one valid image URL' }, { status: 400 })
    }

    const { db } = await import('@/lib/firebase')
    const { collection, getDocs, updateDoc, doc } = await import('firebase/firestore')

    const snap = await getDocs(collection(db, 'auctions'))
    const matches: string[] = []
    for (const d of snap.docs) {
      const data = d.data()
      if (typeof data.title === 'string' && data.title.toLowerCase().includes(needle)) {
        await updateDoc(doc(db, 'auctions', d.id), { images: cleanImages })
        matches.push(d.id)
      }
    }

    return NextResponse.json({ success: true, updated: matches })
  } catch (err) {
    console.error('[update-auction] Error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
