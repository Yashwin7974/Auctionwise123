import { NextRequest, NextResponse } from 'next/server'
import { Timestamp } from 'firebase-admin/firestore'
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin'

export const dynamic = 'force-dynamic'

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message)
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
  if (value && typeof (value as { _seconds?: unknown })._seconds === 'number') {
    const ts = value as { _seconds: number; _nanoseconds?: number }
    return ts._seconds * 1000 + Math.floor((ts._nanoseconds ?? 0) / 1_000_000)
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

    const adminAuth = getAdminAuth()
    let user: { uid: string; email: string }
    try {
      const decoded = await adminAuth.verifyIdToken(token)
      user = {
        uid:   decoded.uid,
        email: typeof decoded.email === 'string' ? decoded.email : '',
      }
    } catch {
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

    // ── 3. Atomic transactional bid placement ────────────────────────────────
    const db         = getAdminDb()
    const auctionRef = db.collection('auctions').doc(cleanAuctionId)
    const masked     = maskEmail(user.email)

    const placedBid = await db.runTransaction(async tx => {
      const auctionSnap = await tx.get(auctionRef)
      if (!auctionSnap.exists) {
        throw new HttpError(404, 'Auction not found')
      }

      const auction = auctionSnap.data() ?? {}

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
