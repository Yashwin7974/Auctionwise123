import {
  collection,
  doc,
  getDocs,
  getDoc,
  addDoc,
  onSnapshot,
  query,
  orderBy,
  where,
  Timestamp,
  type Unsubscribe,
  limit,
  serverTimestamp,
} from 'firebase/firestore'
import { db } from './firebase'

// ── Types ────────────────────────────────────────────────────────────────────

export interface Bid {
  userId:    string
  userEmail: string
  amount:    number
  timestamp: Timestamp | number
}

export interface Auction {
  id:             string
  title:          string
  description:    string
  images:         string[]
  category:       string
  condition:      string
  startingPrice:  number
  currentBid:     number
  endTime:        Timestamp | number
  createdBy:      string
  createdByEmail: string
  createdAt:      Timestamp | number
  bids:           Bid[]
  status:         'active' | 'ended'
  totalBids:      number
}

// ── Collection reference ─────────────────────────────────────────────────────
const auctionsRef = () => collection(db, 'auctions')

// ── Get all auctions ─────────────────────────────────────────────────────────
export async function getAuctions(): Promise<Auction[]> {
  const q = query(auctionsRef(), orderBy('endTime', 'asc'))
  const snap = await getDocs(q)
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Auction))
}

// ── Get single auction ───────────────────────────────────────────────────────
export async function getAuction(id: string): Promise<Auction | null> {
  if (!id || id.includes('/')) return null
  const ref  = doc(db, 'auctions', id)
  const snap = await getDoc(ref)
  if (!snap.exists()) return null
  return { id: snap.id, ...snap.data() } as Auction
}

// ── Real-time subscription to a single auction ───────────────────────────────
export function subscribeToAuction(
  id: string,
  callback: (auction: Auction | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  if (!id || id.includes('/')) {
    callback(null)
    return () => {}
  }
  const ref = doc(db, 'auctions', id)
  return onSnapshot(
    ref,
    snap => {
      if (!snap.exists()) {
        callback(null)
        return
      }
      callback({ id: snap.id, ...snap.data() } as Auction)
    },
    err => {
      console.error(`[subscribeToAuction] Error for ${id}:`, err)
      if (onError) onError(err)
      else callback(null)
    },
  )
}

// ── Real-time subscription to all auctions ───────────────────────────────────
export function subscribeToAuctions(
  callback: (auctions: Auction[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const q = query(auctionsRef(), orderBy('endTime', 'asc'))
  return onSnapshot(
    q,
    snap => {
      callback(snap.docs.map(d => ({ id: d.id, ...d.data() } as Auction)))
    },
    err => {
      console.error('[subscribeToAuctions] Error:', err)
      if (onError) onError(err)
      else callback([])
    },
  )
}

// ── Get featured auctions (soonest ending, active) ───────────────────────────
export async function getFeaturedAuctions(): Promise<Auction[]> {
  const now = Timestamp.now()
  const q = query(
    auctionsRef(),
    where('endTime', '>', now),
    orderBy('endTime', 'asc'),
    limit(6),
  )
  const snap = await getDocs(q)
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Auction))
}

// ── Get user's created auctions ──────────────────────────────────────────────
export async function getUserAuctions(userId: string): Promise<Auction[]> {
  if (!userId) return []
  const q = query(auctionsRef(), where('createdBy', '==', userId))
  const snap = await getDocs(q)
  const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as Auction))
  const toMs = (v: Timestamp | number | undefined) =>
    typeof v === 'number' ? v : (v?.toMillis?.() ?? 0)
  list.sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt))
  return list
}

// ── Get auctions where user has bid ──────────────────────────────────────────
export async function getUserBidAuctions(userId: string): Promise<Auction[]> {
  if (!userId) return []
  const all = await getAuctions()
  return all.filter(a => a.bids?.some(b => b.userId === userId))
}

// ── Create auction ───────────────────────────────────────────────────────────
export async function createAuction(
  data: Omit<Auction, 'id' | 'createdAt' | 'currentBid' | 'bids' | 'totalBids' | 'status'>,
): Promise<string> {
  const ref = await addDoc(auctionsRef(), {
    ...data,
    currentBid: data.startingPrice,
    bids:       [],
    totalBids:  0,
    status:     'active',
    createdAt:  serverTimestamp(),
  })
  return ref.id
}

// ── Seed helper (called by /api/seed) ────────────────────────────────────────
export async function seedAuctions(): Promise<void> {
  const existing = await getDocs(query(auctionsRef(), limit(1)))
  if (!existing.empty) {
    throw new Error('Auctions already seeded')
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

  for (const item of items) {
    await addDoc(auctionsRef(), {
      ...item,
      currentBid:     item.startingPrice,
      bids:           [],
      totalBids:      0,
      status:         'active',
      createdBy:      'system',
      createdByEmail: 'admin@auctionwise.com',
      createdAt:      serverTimestamp(),
    })
  }
}
