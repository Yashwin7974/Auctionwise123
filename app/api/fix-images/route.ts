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
    const { db } = await import('@/lib/firebase')
    const { collection, getDocs, doc, updateDoc } = await import('firebase/firestore')

    const snap = await getDocs(collection(db, 'auctions'))
    let count = 0
    for (const d of snap.docs) {
      const data = d.data()
      if (Array.isArray(data.images) && data.images.length > 1 && typeof data.images[0] === 'string') {
        await updateDoc(doc(db, 'auctions', d.id), { images: [data.images[0]] })
        count++
      }
    }
    return NextResponse.json({ success: true, count })
  } catch (err) {
    console.error('[fix-images] Error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
