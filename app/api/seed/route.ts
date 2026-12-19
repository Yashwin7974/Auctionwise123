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

export async function POST(req: NextRequest) {
  if (!isAuthorized(req.headers.get('x-seed-secret'))) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  try {
    // Lazy import to avoid build-time Firebase initialization
    const { seedAuctions } = await import('@/lib/db')
    await seedAuctions()
    return NextResponse.json({ success: true, message: '6 auctions seeded successfully' })
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'Auctions already seeded') {
      return NextResponse.json({ error: err.message }, { status: 409 })
    }
    console.error('[seed] Error:', err)
    return NextResponse.json({ error: 'Failed to seed auctions' }, { status: 500 })
  }
}
