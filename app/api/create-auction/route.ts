import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

async function verifyToken(token: string): Promise<{ uid: string; email: string } | null> {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY
  if (!apiKey || apiKey === 'placeholder') return null

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ idToken: token }),
      },
    )
    if (!res.ok) return null
    const data = await res.json()
    const user = data?.users?.[0]
    if (!user?.localId) return null
    return {
      uid:   String(user.localId),
      email: typeof user.email === 'string' ? user.email : '',
    }
  } catch {
    return null
  }
}

function isAdmin(uid: string): boolean {
  const adminOnly = process.env.NEXT_PUBLIC_ADMIN_ONLY === 'true'
  if (!adminOnly) return true
  const adminUids = (process.env.ADMIN_UIDS ?? '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)
  return adminUids.includes(uid)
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

export async function POST(req: NextRequest) {
  try {
    // ── 1. Auth ──────────────────────────────────────────────────────────────
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const token = authHeader.slice(7).trim()
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const user = await verifyToken(token)
    if (!user) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 401 })
    }

    // ── 2. Admin check ───────────────────────────────────────────────────────
    if (!isAdmin(user.uid)) {
      return NextResponse.json({ error: 'Forbidden — admin only' }, { status: 403 })
    }

    // ── 3. Parse & validate body ─────────────────────────────────────────────
    let body: unknown
    try {
      body = await req.json()
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
    }
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
    }

    const {
      title,
      description,
      images,
      category,
      condition,
      startingPrice,
      endTimeMs,
    } = body as Record<string, unknown>

    const cleanTitle       = typeof title === 'string' ? title.trim() : ''
    const cleanDescription = typeof description === 'string' ? description.trim() : ''
    const cleanCategory    = typeof category === 'string' ? category.trim() : ''
    const cleanCondition   =
      typeof condition === 'string' && condition.trim() ? condition.trim() : 'Not specified'

    if (!cleanTitle || !cleanDescription || !cleanCategory) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }
    if (cleanTitle.length > 150) {
      return NextResponse.json({ error: 'Title must be 150 characters or fewer' }, { status: 400 })
    }
    if (cleanDescription.length > 5000) {
      return NextResponse.json({ error: 'Description must be 5000 characters or fewer' }, { status: 400 })
    }

    if (!Array.isArray(images)) {
      return NextResponse.json({ error: 'Images must be an array of URLs' }, { status: 400 })
    }
    const cleanImages = images
      .filter((img): img is string => typeof img === 'string')
      .map(img => img.trim())
      .filter(Boolean)

    if (cleanImages.length === 0) {
      return NextResponse.json({ error: 'At least one image URL is required' }, { status: 400 })
    }
    if (cleanImages.length > 10) {
      return NextResponse.json({ error: 'Maximum 10 image URLs allowed' }, { status: 400 })
    }
    if (!cleanImages.every(isValidImageUrl)) {
      return NextResponse.json({ error: 'All image URLs must be valid http(s) or relative paths' }, { status: 400 })
    }

    if (
      typeof startingPrice !== 'number' ||
      !Number.isFinite(startingPrice) ||
      !Number.isInteger(startingPrice) ||
      startingPrice < 1
    ) {
      return NextResponse.json({ error: 'Starting price must be a whole number of at least 1' }, { status: 400 })
    }

    if (
      typeof endTimeMs !== 'number' ||
      !Number.isFinite(endTimeMs) ||
      endTimeMs <= Date.now()
    ) {
      return NextResponse.json({ error: 'End time must be in the future' }, { status: 400 })
    }

    // ── 4. Lazy Firebase imports ─────────────────────────────────────────────
    const { db } = await import('@/lib/firebase')
    const { collection, addDoc, Timestamp, serverTimestamp } = await import('firebase/firestore')

    const created = await addDoc(collection(db, 'auctions'), {
      title:          cleanTitle,
      description:    cleanDescription,
      images:         cleanImages,
      category:       cleanCategory,
      condition:      cleanCondition,
      startingPrice,
      currentBid:     startingPrice,
      endTime:        Timestamp.fromMillis(Math.floor(endTimeMs)),
      createdBy:      user.uid,
      createdByEmail: user.email || 'unknown',
      bids:           [],
      totalBids:      0,
      status:         'active',
      createdAt:      serverTimestamp(),
    })

    return NextResponse.json({ success: true, id: created.id }, { status: 201 })
  } catch (err) {
    console.error('[create-auction] Error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
