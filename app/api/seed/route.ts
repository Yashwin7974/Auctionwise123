import { timingSafeEqual } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { FieldValue, Timestamp } from 'firebase-admin/firestore'
import { getAdminDb } from '@/lib/firebase-admin'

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
    const db          = getAdminDb()
    const auctionsRef = db.collection('auctions')

    const existing = await auctionsRef.limit(1).get()
    if (!existing.empty) {
      return NextResponse.json({ error: 'Auctions already seeded' }, { status: 409 })
    }

    const now = Date.now()
    const day = 86_400_000

    const items = [
      {
        title:         'Apple iPhone 14 Pro',
        description:   'Brand new iPhone 14 Pro in Deep Purple. 256GB, A16 Bionic chip. Factory unlocked, comes with original box and all accessories. Pristine condition — never opened.',
        images:        [
          'https://images.unsplash.com/photo-1678685888221-cda773a3dcdb?w=800&q=80',
        ],
        category:      'Electronics',
        condition:     'Brand New',
        startingPrice: 70000,
        endTime:       Timestamp.fromMillis(now + 2 * day),
      },
      {
        title:         'ASUS ROG Gaming Laptop',
        description:   'ASUS ROG Strix G15 — AMD Ryzen 9 6900HX, RTX 3070 Ti, 16GB DDR5 RAM, 1TB NVMe SSD. 15.6" 300Hz display. The ultimate gaming machine, lightly used for 3 months.',
        images:        [
          'https://images.unsplash.com/photo-1603302576837-37561b2e2302?w=800&q=80',
        ],
        category:      'Computers',
        condition:     'Like New',
        startingPrice: 55000,
        endTime:       Timestamp.fromMillis(now + 5 * day),
      },
      {
        title:         'Nike Air Jordan 1 Retro High',
        description:   'Nike Air Jordan 1 Retro High OG "Chicago" colorway. Size US 10 (EU 44). Deadstock — never worn, original box included. An iconic sneaker and collector\'s piece.',
        images:        [
          'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=800&q=80',
        ],
        category:      'Fashion',
        condition:     'Brand New',
        startingPrice: 5000,
        endTime:       Timestamp.fromMillis(now + 1 * day),
      },
      {
        title:         'Rolex Submariner Date',
        description:   'Rolex Submariner Date Ref. 126610LN — stainless steel with black dial and Oyster bracelet. Full set including box, papers, and warranty card. 2022 model, excellent condition.',
        images:        [
          'https://images.unsplash.com/photo-1547996160-81dfa63595aa?w=800&q=80',
        ],
        category:      'Luxury',
        condition:     'Excellent',
        startingPrice: 25000,
        endTime:       Timestamp.fromMillis(now + 3 * day),
      },
      {
        title:         'Canon EOS R6 Mark II',
        description:   'Canon EOS R6 Mark II mirrorless camera body. 40MP full-frame sensor, 6K RAW video, IBIS. Includes RF 24-105mm f/4 L IS USM lens, extra batteries, and 256GB CFexpress card.',
        images:        [
          'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=800&q=80',
        ],
        category:      'Photography',
        condition:     'Excellent',
        startingPrice: 40000,
        endTime:       Timestamp.fromMillis(now + 4 * day),
      },
      {
        title:         'Sony PlayStation 5 Console',
        description:   'Sony PS5 Disc Edition with DualSense controller. Includes 2 controllers (one Midnight Black), PS5 media remote, and 5 top games: God of War Ragnarök, Horizon FW, Spider-Man, GT7, Demon\'s Souls.',
        images:        [
          'https://images.unsplash.com/photo-1606813907291-d86efa9b94db?w=800&q=80',
        ],
        category:      'Gaming',
        condition:     'Like New',
        startingPrice: 45000,
        endTime:       Timestamp.fromMillis(now + 7 * day),
      },
    ]

    const batch = db.batch()
    for (const item of items) {
      const ref = auctionsRef.doc()
      batch.set(ref, {
        ...item,
        currentBid:     item.startingPrice,
        bids:           [],
        totalBids:      0,
        status:         'active',
        createdBy:      'system',
        createdByEmail: 'admin@auctionwise.com',
        createdAt:      FieldValue.serverTimestamp(),
      })
    }
    await batch.commit()

    return NextResponse.json({ success: true, message: `${items.length} auctions seeded successfully` })
  } catch (err) {
    console.error('[seed] Error:', err)
    return NextResponse.json({ error: 'Failed to seed auctions' }, { status: 500 })
  }
}
