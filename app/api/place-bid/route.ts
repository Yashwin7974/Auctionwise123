import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

async function getFirebaseDb() {
  const { db } = await import('@/lib/firebase')
  return db
}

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

function maskEmail(email: string): string {
  const trimmed = email.trim()
  const atIndex = trimmed.indexOf('@')
  if (atIndex <= 0 || atIndex === trimmed.length - 1) return 'b***@auctionwise'
  return `${trimmed[0]}***@${trimmed.slice(atIndex + 1)}`
}

function getEndTimeMillis(value: unknown): number | null {
  if (value && typeof (value as { toMillis?: unknown }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis()
  }
  if (value && typeof (value as { seconds?: unknown }).seconds === 'number') {
    const ts = value as { seconds: number; nanoseconds?: number }
    return ts.seconds * 1000 + Math.floor((ts.nanoseconds ?? 0) / 1_000_000)
  }
  return null
}

export async function POST(req: NextRequest) {
  try {
    // ── 1. Auth ──────────────────────────────────────────────────────────────
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Unauthorized — no token' }, { status: 401 })
    }
    const token = authHeader.slice(7).trim()
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized — empty token' }, { status: 401 })
    }
    const user = await verifyToken(token)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized — invalid token' }, { status: 401 })
    }

    // ── 2. Parse & validate body ─────────────────────────────────────────────
    let body: unknown
    try {
      body = await req.json()
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
    }
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
    }

    const { auctionId, amount } = body as { auctionId?: unknown; amount?: unknown }
    const cleanAuctionId = typeof auctionId === 'string' ? auctionId.trim() : ''
    if (!cleanAuctionId || cleanAuctionId.includes('/')) {
      return NextResponse.json({ error: 'Invalid auctionId' }, { status: 400 })
    }
    if (
      typeof amount !== 'number' ||
      !Number.isFinite(amount) ||
      !Number.isInteger(amount) ||
      amount <= 0
    ) {
      return NextResponse.json(
        { error: 'Bid amount must be a positive whole number' },
        { status: 400 },
      )
    }

    // ── 3. Lazy Firebase imports ─────────────────────────────────────────────
    const db = await getFirebaseDb()
    const { doc, runTransaction, Timestamp } = await import('firebase/firestore')

    // ── 4. Atomic transactional bid placement ────────────────────────────────
    const auctionRef = doc(db, 'auctions', cleanAuctionId)
    const masked     = maskEmail(user.email)

    const placedBid = await runTransaction(db, async tx => {
      const auctionSnap = await tx.get(auctionRef)
      if (!auctionSnap.exists()) {
        throw new HttpError(404, 'Auction not found')
      }

      const auction = auctionSnap.data()

      if (auction.status === 'ended') {
        throw new HttpError(400, 'Auction has ended')
      }

      const endTimeMs = getEndTimeMillis(auction.endTime)
      const now       = Timestamp.now()
      if (endTimeMs === null || endTimeMs <= now.toMillis()) {
        throw new HttpError(400, 'Auction has ended')
      }

      if (typeof auction.createdBy === 'string' && auction.createdBy === user.uid) {
        throw new HttpError(400, 'You cannot bid on your own auction')
      }

      const currentBid =
        typeof auction.currentBid === 'number' && Number.isFinite(auction.currentBid)
          ? auction.currentBid
          : Number(auction.startingPrice ?? 0)

      if (amount <= currentBid) {
        throw new HttpError(
          400,
          `Bid must exceed current bid of ₹${currentBid.toLocaleString('en-IN')}`,
        )
      }

      const currentBids = Array.isArray(auction.bids) ? auction.bids : []
      const newBid = {
        userId:    user.uid,
        userEmail: masked,
        amount,
        timestamp: now,
      }

      tx.update(auctionRef, {
        currentBid: amount,
        totalBids:
          (typeof auction.totalBids === 'number' && Number.isFinite(auction.totalBids)
            ? auction.totalBids
            : currentBids.length) + 1,
        bids: [...currentBids, newBid],
      })

      return {
        userId:      newBid.userId,
        userEmail:   newBid.userEmail,
        amount:      newBid.amount,
        timestamp:   now.toDate().toISOString(),
        timestampMs: now.toMillis(),
      }
    })

    return NextResponse.json({ success: true, bid: placedBid }, { status: 200 })
  } catch (err) {
    if (err instanceof HttpError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    console.error('[place-bid] Error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
