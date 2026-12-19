'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { motion } from 'framer-motion'
import {
  LayoutDashboard, Gavel, PlusCircle, Trophy, Clock,
  TrendingUp, ChevronRight, Loader2, X, ImageOff,
} from 'lucide-react'
import { useAuth } from '@/components/AuthProvider'
import { subscribeToAuctions, type Auction } from '@/lib/db'
import Timer, { toMillis } from '@/components/Timer'
import toast from 'react-hot-toast'
import { getIdToken } from '@/lib/auth'

const OPTIMIZED_HOSTS = new Set([
  'images.unsplash.com',
  'plus.unsplash.com',
  'firebasestorage.googleapis.com',
  'lh3.googleusercontent.com',
])

function isValidImageUrl(url: string): boolean {
  const trimmed = url.trim()
  if (!trimmed) return false
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false
    if (parsed.hostname.includes('google.') && parsed.pathname.startsWith('/imgres')) return false
    return true
  } catch {
    return false
  }
}

function shouldSkipOptimization(src: string): boolean {
  if (src.startsWith('/')) return false
  try {
    return !OPTIMIZED_HOSTS.has(new URL(src).hostname)
  } catch {
    return true
  }
}

function getTopBid(auction: Auction) {
  const bids = auction.bids ?? []
  if (bids.length === 0) return null
  return [...bids].sort((a, b) => {
    if (b.amount !== a.amount) return b.amount - a.amount
    return toMillis(b.timestamp) - toMillis(a.timestamp)
  })[0]
}

// ── Mini auction row ─────────────────────────────────────────────────────────
function AuctionRow({
  auction,
  myBid,
  isTopBidder = false,
}: {
  auction: Auction
  myBid?: number
  isTopBidder?: boolean
}) {
  const [imgFailed, setImgFailed] = useState(false)
  const rawImg    = auction.images?.[0]
  const validImg  = rawImg && isValidImageUrl(rawImg) && !imgFailed ? rawImg : null
  const endMs     = toMillis(auction.endTime)
  const isEnded   = auction.status === 'ended' || (endMs > 0 && endMs <= Date.now()) || endMs === 0
  const hasBid    = myBid !== undefined
  const isWinner  = hasBid && isEnded && isTopBidder
  const isLeading = hasBid && !isEnded && isTopBidder
  const isOutbid  = hasBid && !isTopBidder
  const totalBids = auction.totalBids ?? 0

  return (
    <Link href={`/auctions/${auction.id}`} className="block">
      <div className="flex items-center gap-4 p-4 rounded-xl border border-slate-200 dark:border-white/5 bg-white dark:bg-dark-700/40 hover:bg-slate-50 dark:hover:bg-dark-600/60 hover:border-primary-500/30 dark:hover:border-white/10 transition-all group shadow-sm dark:shadow-none">
        {validImg ? (
          <div className="relative w-14 h-14 rounded-lg overflow-hidden shrink-0 bg-slate-200 dark:bg-dark-600">
            <Image
              src={validImg}
              alt={auction.title}
              fill
              className="object-cover"
              sizes="56px"
              unoptimized={shouldSkipOptimization(validImg)}
              onError={() => setImgFailed(true)}
            />
          </div>
        ) : (
          <div className="w-14 h-14 rounded-lg shrink-0 bg-slate-100 dark:bg-dark-600 flex items-center justify-center text-slate-400 dark:text-white/20">
            <ImageOff size={18} />
          </div>
        )}
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-sm text-slate-900 dark:text-white truncate group-hover:text-primary-600 dark:group-hover:text-primary-300 transition-colors">
            {auction.title}
          </h3>
          <div className="flex flex-wrap items-center gap-3 mt-1">
            <span className="text-xs text-accent-600 dark:text-accent-400 font-bold font-mono">
              ₹{(auction.currentBid ?? 0).toLocaleString('en-IN')}
            </span>
            {isEnded ? (
              <span className="text-xs text-red-500 dark:text-red-400">Ended</span>
            ) : (
              <Timer endTime={auction.endTime} compact />
            )}
            {!hasBid && (
              <span className="text-xs text-slate-400 dark:text-white/30">
                {totalBids} bid{totalBids !== 1 ? 's' : ''}
              </span>
            )}
          </div>
        </div>
        <div className="text-right shrink-0">
          {isWinner && <span className="text-xs font-bold text-accent-600 dark:text-accent-400">🏆 Won</span>}
          {isLeading && <span className="text-xs font-bold text-green-600 dark:text-green-400">↑ Leading</span>}
          {isOutbid && (
            <span className={`text-xs font-semibold ${isEnded ? 'text-red-500 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'}`}>
              Outbid
            </span>
          )}
          <ChevronRight size={14} className="text-slate-400 dark:text-white/20 group-hover:text-slate-600 dark:group-hover:text-white/50 mt-1 ml-auto" />
        </div>
      </div>
    </Link>
  )
}

// ── Create auction modal ──────────────────────────────────────────────────────
function CreateAuctionModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({
    title:         '',
    description:   '',
    category:      'Electronics',
    condition:     'Like New',
    startingPrice: '',
    images:        '',
    durationDays:  '3',
  })

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [loading, onClose])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()

    const title = form.title.trim()
    const description = form.description.trim()
    const startingPrice = Number(form.startingPrice)
    const imageList = form.images.split('\n').map(s => s.trim()).filter(Boolean)

    if (!title || !description) {
      toast.error('Please enter a title and description')
      return
    }
    if (!Number.isFinite(startingPrice) || !Number.isInteger(startingPrice) || startingPrice < 1) {
      toast.error('Starting price must be a whole number of at least ₹1')
      return
    }
    if (imageList.length === 0) {
      toast.error('Please add at least one image URL')
      return
    }
    if (imageList.length > 10) {
      toast.error('You can add up to 10 image URLs')
      return
    }
    if (imageList.some(url => !isValidImageUrl(url))) {
      toast.error('Please enter direct image URLs (https://, http://, or / — not Google Images links)')
      return
    }

    setLoading(true)
    try {
      const token = await getIdToken()
      if (!token) {
        toast.error('Session expired — please log in again')
        return
      }
      const endTimeMs = Date.now() + Number(form.durationDays) * 86_400_000
      const res = await fetch('/api/create-auction', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({
          title,
          description,
          category:      form.category,
          condition:     form.condition,
          startingPrice,
          images:        imageList,
          endTimeMs,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) toast.error(data.error ?? 'Failed to create auction')
      else { toast.success('Auction created!'); onCreated(); onClose() }
    } catch { toast.error('Network error — please try again') }
    finally { setLoading(false) }
  }

  const set = (k: string, v: string) => setForm(prev => ({ ...prev, [k]: v }))

  const inputCls = "w-full px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-dark-600 border border-slate-200 dark:border-white/5 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-primary-500/50 placeholder-slate-400 dark:placeholder-white/20 transition-all"

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={e => { if (e.target === e.currentTarget && !loading) onClose() }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-full max-w-lg bg-white dark:bg-dark-700 rounded-2xl border border-slate-200 dark:border-white/10 shadow-2xl overflow-y-auto max-h-[90vh]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-auction-title"
      >
        <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-white/5">
          <h2 id="create-auction-title" className="font-bold text-slate-900 dark:text-white font-outfit">Create Auction</h2>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 dark:text-white/40 dark:hover:text-white transition-colors"
          >
            <X size={18} />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs text-slate-500 dark:text-white/40 mb-1.5 uppercase tracking-wider">Title *</label>
            <input required value={form.title} onChange={e => set('title', e.target.value)} placeholder="iPhone 14 Pro" className={inputCls} />
          </div>
          <div>
            <label className="block text-xs text-slate-500 dark:text-white/40 mb-1.5 uppercase tracking-wider">Description *</label>
            <textarea required value={form.description} onChange={e => set('description', e.target.value)} rows={3} placeholder="Describe the item..." className={inputCls + ' resize-none'} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 dark:text-white/40 mb-1.5 uppercase tracking-wider">Category</label>
              <select value={form.category} onChange={e => set('category', e.target.value)} className={inputCls}>
                {['Electronics','Computers','Fashion','Luxury','Photography','Gaming','Other'].map(c => (
                  <option key={c} className="bg-white text-slate-900 dark:bg-dark-700 dark:text-white">{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-white/40 mb-1.5 uppercase tracking-wider">Condition</label>
              <select value={form.condition} onChange={e => set('condition', e.target.value)} className={inputCls}>
                {['Brand New','Like New','Excellent','Good','Fair'].map(c => (
                  <option key={c} className="bg-white text-slate-900 dark:bg-dark-700 dark:text-white">{c}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 dark:text-white/40 mb-1.5 uppercase tracking-wider">Starting Price (₹) *</label>
              <input required type="number" min={1} step={1} value={form.startingPrice} onChange={e => set('startingPrice', e.target.value)} placeholder="5000" className={inputCls} />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-white/40 mb-1.5 uppercase tracking-wider">Duration (days)</label>
              <select value={form.durationDays} onChange={e => set('durationDays', e.target.value)} className={inputCls}>
                {['1','2','3','5','7','14'].map(d => (
                  <option key={d} value={d} className="bg-white text-slate-900 dark:bg-dark-700 dark:text-white">
                    {d} day{Number(d) > 1 ? 's' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-500 dark:text-white/40 mb-1.5 uppercase tracking-wider">Image URLs * (1–10, one per line)</label>
            <textarea required value={form.images} onChange={e => set('images', e.target.value)} rows={3} placeholder="https://images.unsplash.com/..." className={inputCls + ' resize-none font-mono text-xs'} />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-primary-600 hover:bg-primary-500 text-white font-semibold text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loading ? <><Loader2 size={16} className="animate-spin" /> Creating...</> : <><PlusCircle size={16} /> Create Auction</>}
          </button>
        </form>
      </motion.div>
    </div>
  )
}

// ── Dashboard page ────────────────────────────────────────────────────────────
export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth()
  const router = useRouter()

  const [myAuctions, setMyAuctions]   = useState<Auction[]>([])
  const [bidAuctions, setBidAuctions] = useState<Auction[]>([])
  const [dataLoading, setDataLoading] = useState(true)
  const [dataError, setDataError]     = useState<string | null>(null)
  const [showCreate, setShowCreate]   = useState(false)
  const [activeTab, setActiveTab]     = useState<'bids' | 'auctions'>('bids')

  // Redirect if not authed
  useEffect(() => {
    if (!authLoading && !user) router.replace('/login')
  }, [user, authLoading, router])

  useEffect(() => {
    if (!user) return
    setDataLoading(true)
    setDataError(null)
    const unsub = subscribeToAuctions(
      (all) => {
        const mine = all.filter(a => a.createdBy === user.uid)
        const bidded = all.filter(a => a.bids?.some(b => b.userId === user.uid))

        // Sort mine by createdAt desc
        mine.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))
        // Sort bidded by endTime asc (soonest ending first)
        bidded.sort((a, b) => toMillis(a.endTime) - toMillis(b.endTime))

        setMyAuctions(mine)
        setBidAuctions(bidded)
        setDataError(null)
        setDataLoading(false)
      },
      () => {
        setDataError('Failed to load your dashboard data. Please refresh and try again.')
        setDataLoading(false)
      },
    )
    return unsub
  }, [user])

  if (authLoading || !user) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-dark-900 flex items-center justify-center">
        <Loader2 size={32} className="animate-spin text-primary-400" />
      </div>
    )
  }

  const now = Date.now()
  const isAuctionEnded = (a: Auction) => {
    const endMs = toMillis(a.endTime)
    return a.status === 'ended' || (endMs > 0 && endMs <= now) || endMs === 0
  }

  const getMyHighestBid = (a: Auction) =>
    [...(a.bids ?? [])].filter(b => b.userId === user.uid).sort((x, y) => y.amount - x.amount)[0]?.amount

  const activeBids = bidAuctions.filter(a => !isAuctionEnded(a))
  const wonBids    = bidAuctions.filter(a => isAuctionEnded(a) && getTopBid(a)?.userId === user.uid)
  const lostBids   = bidAuctions.filter(a => isAuctionEnded(a) && getTopBid(a)?.userId !== user.uid)

  const stats = [
    { label: 'Active Bids',       value: activeBids.length,       icon: TrendingUp, color: 'text-primary-600 dark:text-primary-400' },
    { label: 'Auctions Won',      value: wonBids.length,          icon: Trophy,     color: 'text-accent-600 dark:text-accent-400' },
    { label: 'My Auctions',       value: myAuctions.length,       icon: Gavel,      color: 'text-green-600 dark:text-green-400' },
    { label: 'Total Bids Placed', value: bidAuctions.reduce((s, a) => s + (a.bids?.filter(b => b.userId === user.uid).length ?? 0), 0), icon: Clock, color: 'text-blue-600 dark:text-blue-400' },
  ]

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-dark-900 text-slate-900 dark:text-white pt-24 pb-20 transition-colors duration-200">
      {showCreate && (
        <CreateAuctionModal onClose={() => setShowCreate(false)} onCreated={() => {}} />
      )}

      <div className="section-wrap">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-10"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-600/15 dark:bg-primary-600/20 flex items-center justify-center">
              <LayoutDashboard size={20} className="text-primary-600 dark:text-primary-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold font-outfit text-slate-900 dark:text-white">Dashboard</h1>
              <p className="text-xs text-slate-500 dark:text-white/40">{user.displayName ?? user.email}</p>
            </div>
          </div>
          <motion.button
            type="button"
            whileHover={{ scale: 1.04 }}
            onClick={() => setShowCreate(true)}
            className="w-full sm:w-auto flex items-center justify-center gap-2 bg-primary-600 hover:bg-primary-500 text-white font-semibold px-5 py-2.5 rounded-xl text-sm shadow-lg shadow-primary-500/20 transition-colors"
          >
            <PlusCircle size={16} /> Create Auction
          </motion.button>
        </motion.div>

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
          {stats.map(({ label, value, icon: Icon, color }, i) => (
            <motion.div
              key={label}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.07 }}
              className="p-5 rounded-2xl border border-slate-200 dark:border-white/5 bg-white dark:bg-dark-700/60 backdrop-blur-sm shadow-sm dark:shadow-none"
            >
              <div className={`${color} mb-3`}><Icon size={22} /></div>
              <p className="text-2xl font-bold font-outfit text-slate-900 dark:text-white">{value}</p>
              <p className="text-xs text-slate-500 dark:text-white/40 mt-0.5">{label}</p>
            </motion.div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-slate-200/70 dark:bg-dark-700/60 rounded-xl p-1 mb-6 w-fit">
          {(['bids', 'auctions'] as const).map(tab => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-5 py-2 rounded-lg text-sm font-semibold transition-all capitalize ${
                activeTab === tab
                  ? 'bg-primary-600 text-white shadow-lg shadow-primary-500/20'
                  : 'text-slate-600 dark:text-white/40 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab === 'bids' ? 'My Bids' : 'My Auctions'}
            </button>
          ))}
        </div>

        {/* Tab content */}
        {dataLoading ? (
          <div className="space-y-3">
            {Array(4).fill(0).map((_, i) => (
              <div key={i} className="h-20 rounded-xl skeleton" />
            ))}
          </div>
        ) : dataError ? (
          <div className="py-16 text-center">
            <p className="text-red-500 dark:text-red-400 font-medium">{dataError}</p>
          </div>
        ) : activeTab === 'bids' ? (
          <div className="space-y-6">
            {activeBids.length > 0 && (
              <div>
                <h2 className="text-sm font-semibold text-slate-600 dark:text-white/60 uppercase tracking-wider mb-3">Active Bids ({activeBids.length})</h2>
                <div className="space-y-2">
                  {activeBids.map(a => (
                    <AuctionRow
                      key={a.id}
                      auction={a}
                      myBid={getMyHighestBid(a)}
                      isTopBidder={getTopBid(a)?.userId === user.uid}
                    />
                  ))}
                </div>
              </div>
            )}
            {wonBids.length > 0 && (
              <div>
                <h2 className="text-sm font-semibold text-accent-600 dark:text-accent-400 uppercase tracking-wider mb-3">🏆 Won ({wonBids.length})</h2>
                <div className="space-y-2">
                  {wonBids.map(a => (
                    <AuctionRow
                      key={a.id}
                      auction={a}
                      myBid={getMyHighestBid(a)}
                      isTopBidder
                    />
                  ))}
                </div>
              </div>
            )}
            {lostBids.length > 0 && (
              <div>
                <h2 className="text-sm font-semibold text-red-500/80 dark:text-red-400/70 uppercase tracking-wider mb-3">Outbid ({lostBids.length})</h2>
                <div className="space-y-2">
                  {lostBids.map(a => (
                    <AuctionRow
                      key={a.id}
                      auction={a}
                      myBid={getMyHighestBid(a)}
                      isTopBidder={false}
                    />
                  ))}
                </div>
              </div>
            )}
            {bidAuctions.length === 0 && (
              <div className="py-16 text-center">
                <Gavel size={36} className="mx-auto mb-4 text-slate-300 dark:text-white/10" />
                <p className="text-slate-500 dark:text-white/30">You haven&apos;t placed any bids yet.</p>
                <Link href="/auctions" className="inline-block mt-4 px-6 py-2 rounded-xl bg-primary-600/15 dark:bg-primary-600/20 border border-primary-500/30 text-primary-700 dark:text-primary-400 text-sm hover:bg-primary-600/25 dark:hover:bg-primary-600/30 transition-colors">
                  Browse Auctions
                </Link>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {myAuctions.length === 0 ? (
              <div className="py-16 text-center">
                <PlusCircle size={36} className="mx-auto mb-4 text-slate-300 dark:text-white/10" />
                <p className="text-slate-500 dark:text-white/30">You haven&apos;t created any auctions.</p>
                <button
                  type="button"
                  onClick={() => setShowCreate(true)}
                  className="inline-block mt-4 px-6 py-2 rounded-xl bg-primary-600/15 dark:bg-primary-600/20 border border-primary-500/30 text-primary-700 dark:text-primary-400 text-sm hover:bg-primary-600/25 dark:hover:bg-primary-600/30 transition-colors"
                >
                  Create Your First Auction
                </button>
              </div>
            ) : (
              myAuctions.map(a => <AuctionRow key={a.id} auction={a} />)
            )}
          </div>
        )}
      </div>
    </div>
  )
}
