import { initializeApp, getApps, getApp, cert, type App } from 'firebase-admin/app'
import { getAuth, type Auth } from 'firebase-admin/auth'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'

export interface SerializedBid {
  userId:    string
  userEmail: string
  amount:    number
  timestamp: number
}

export interface SerializedAuction {
  id:             string
  title:          string
  description:    string
  images:         string[]
  category:       string
  condition:      string
  startingPrice:  number
  currentBid:     number
  endTime:        number
  createdBy:      string
  createdByEmail: string
  createdAt:      number
  bids:           SerializedBid[]
  status:         'active' | 'ended'
  totalBids:      number
}

function normalizePrivateKey(raw: string): string {
  const trimmed = raw.trim()
  const unquoted =
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
      ? trimmed.slice(1, -1)
      : trimmed
  return unquoted.replace(/\\n/g, '\n')
}

function toEpochMs(value: unknown): number {
  if (value == null) return 0
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0
  if (typeof value === 'string') {
    const parsed = Date.parse(value)
    return Number.isNaN(parsed) ? 0 : parsed
  }
  if (value instanceof Date) {
    const ms = value.getTime()
    return Number.isNaN(ms) ? 0 : ms
  }
  if (typeof value === 'object') {
    const obj = value as {
      toMillis?: () => number
      seconds?: unknown
      nanoseconds?: unknown
      _seconds?: unknown
      _nanoseconds?: unknown
    }
    if (typeof obj.toMillis === 'function') {
      const ms = obj.toMillis()
      return Number.isFinite(ms) ? ms : 0
    }
    if (typeof obj.seconds === 'number') {
      const ns = typeof obj.nanoseconds === 'number' ? obj.nanoseconds : 0
      return obj.seconds * 1000 + Math.floor(ns / 1_000_000)
    }
    if (typeof obj._seconds === 'number') {
      const ns = typeof obj._nanoseconds === 'number' ? obj._nanoseconds : 0
      return obj._seconds * 1000 + Math.floor(ns / 1_000_000)
    }
  }
  return 0
}

function getAdminApp(): App {
  if (getApps().length > 0) {
    return getApp()
  }

  const projectId =
    process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL
  const rawPrivateKey = process.env.FIREBASE_PRIVATE_KEY

  if (!projectId || !clientEmail || !rawPrivateKey) {
    throw new Error(
      'Missing Firebase Admin credentials (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY)',
    )
  }

  return initializeApp({
    credential: cert({
      projectId,
      clientEmail,
      privateKey: normalizePrivateKey(rawPrivateKey),
    }),
  })
}

export function getAdminDb(): Firestore {
  return getFirestore(getAdminApp())
}

export function getAdminAuth(): Auth {
  return getAuth(getAdminApp())
}

export async function getInitialAuctionsAdmin(limitCount = 50): Promise<SerializedAuction[]> {
  try {
    const safeLimit =
      Number.isFinite(limitCount) && limitCount > 0 ? Math.min(Math.floor(limitCount), 200) : 50
    const db = getAdminDb()
    const snap = await db
      .collection('auctions')
      .orderBy('endTime', 'asc')
      .limit(safeLimit)
      .get()

    return snap.docs.map(d => {
      const data = d.data() ?? {}
      const rawBids = Array.isArray(data.bids) ? data.bids : []
      const bids: SerializedBid[] = rawBids.map((b: Record<string, unknown>) => ({
        userId:    typeof b?.userId === 'string' ? b.userId : '',
        userEmail: typeof b?.userEmail === 'string' ? b.userEmail : '',
        amount:    typeof b?.amount === 'number' && Number.isFinite(b.amount) ? b.amount : 0,
        timestamp: toEpochMs(b?.timestamp),
      }))

      const startingPrice =
        typeof data.startingPrice === 'number' && Number.isFinite(data.startingPrice)
          ? data.startingPrice
          : 0
      const currentBid =
        typeof data.currentBid === 'number' && Number.isFinite(data.currentBid)
          ? data.currentBid
          : startingPrice

      return {
        id:             d.id,
        title:          typeof data.title === 'string' ? data.title : '',
        description:    typeof data.description === 'string' ? data.description : '',
        images:         Array.isArray(data.images)
          ? data.images.filter((img): img is string => typeof img === 'string')
          : [],
        category:       typeof data.category === 'string' ? data.category : 'Other',
        condition:      typeof data.condition === 'string' ? data.condition : 'Not specified',
        startingPrice,
        currentBid,
        endTime:        toEpochMs(data.endTime),
        createdBy:      typeof data.createdBy === 'string' ? data.createdBy : '',
        createdByEmail: typeof data.createdByEmail === 'string' ? data.createdByEmail : '',
        createdAt:      toEpochMs(data.createdAt),
        bids,
        status:         data.status === 'ended' ? 'ended' : 'active',
        totalBids:
          typeof data.totalBids === 'number' && Number.isFinite(data.totalBids)
            ? data.totalBids
            : bids.length,
      }
    })
  } catch (err) {
    console.warn('[getInitialAuctionsAdmin] Falling back to empty list:', err instanceof Error ? err.message : err)
    return []
  }
}
