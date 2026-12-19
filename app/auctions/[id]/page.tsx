'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { motion, AnimatePresence } from 'framer-motion'
import { ChevronLeft, ChevronRight, Tag, Award, TrendingUp, Gavel, AlertCircle } from 'lucide-react'
import { subscribeToAuction, type Auction } from '@/lib/db'
import Timer, { toMillis } from '@/components/Timer'
import BidBox from '@/components/BidBox'
import BidHistory from '@/components/BidHistory'
import { AuctionCardSkeleton } from '@/components/AuctionCard'
import { getIdToken } from '@/lib/auth'
import { useAuth } from '@/components/AuthProvider'

const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1612817288484-6f916006741a?w=800&q=80'
const OPTIMIZED_HOSTS = new Set([
  'images.unsplash.com',
  'plus.unsplash.com',
  'firebasestorage.googleapis.com',
  'lh3.googleusercontent.com',
])

function isValidImageUrl(url: string | undefined): url is string {
  if (!url) return false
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

// ── Auto-bidder (demo) ────────────────────────────────────────────────────────
function useAutoBidder(auction: Auction | null) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const auctionRef = useRef<Auction | null>(auction)
  const { user } = useAuth()

  useEffect(() => {
    auctionRef.current = auction
  }, [auction])

  useEffect(() => {
    if (process.env.NEXT_PUBLIC_DEMO_MODE !== 'true') return
    if (!auction?.id || !user) return
    if (auction.status === 'ended' || toMillis(auction.endTime) <= Date.now()) return
    if (auction.createdBy === user.uid) return

    let cancelled = false

    const schedule = () => {
      const delay = 15_000 + Math.random() * 30_000 // 15–45 sec
      timerRef.current = setTimeout(async () => {
        if (cancelled) return
        const latest = auctionRef.current
        if (!latest || latest.status === 'ended' || toMillis(latest.endTime) <= Date.now()) return
        if (latest.createdBy === user.uid) return

        try {
          const token = await getIdToken()
          if (!token || cancelled) return
          const minBid = Math.round(latest.currentBid) + Math.floor(Math.random() * 3 + 1) * 100
          await fetch('/api/place-bid', {
            method:  'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body:    JSON.stringify({ auctionId: latest.id, amount: minBid }),
          })
        } catch { /* silent */ }

        if (!cancelled) schedule()
      }, delay)
    }

    schedule()
    return () => {
      cancelled = true
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [auction?.id, auction?.status, auction?.createdBy, user]) // eslint-disable-line react-hooks/exhaustive-deps
}

export default function AuctionDetailPage() {
  const params = useParams<{ id: string }>()
  const id = typeof params?.id === 'string' ? params.id : ''
  const [auction,      setAuction]      = useState<Auction | null | undefined>(undefined)
  const [loadError,    setLoadError]    = useState<string | null>(null)
  const [imgIndex,     setImgIndex]     = useState(0)
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({})
  const [expired,      setExpired]      = useState(false)
  const [pulse,        setPulse]        = useState(false)
  const prevBid                         = useRef<number | null>(null)
  const pulseTimerRef                   = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Real-time subscription
  useEffect(() => {
    setAuction(undefined)
    setLoadError(null)
    setImgIndex(0)
    setBrokenImages({})
    setExpired(false)
    prevBid.current = null

    if (!id) {
      setAuction(null)
      return
    }

    const unsub = subscribeToAuction(
      id,
      data => {
        setAuction(data)
        setLoadError(null)
        if (data) {
          if (prevBid.current !== null && data.currentBid !== prevBid.current) {
            setPulse(true)
            if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current)
            pulseTimerRef.current = setTimeout(() => setPulse(false), 1000)
          }
          prevBid.current = data.currentBid
        }
      },
      () => {
        setLoadError('Unable to load this auction right now. Please try again later.')
        setAuction(null)
      },
    )

    return () => {
      unsub()
      if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current)
    }
  }, [id])

  // Auto-bidder demo
  useAutoBidder(auction ?? null)

  const handleExpire = useCallback(() => setExpired(true), [])

  if (auction === undefined) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-dark-900 pt-28 pb-20 section-wrap">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <AuctionCardSkeleton />
          <div className="space-y-4">
            {Array(4).fill(0).map((_, i) => (
              <div key={i} className="h-12 rounded-xl skeleton" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-dark-900 pt-28 pb-20 section-wrap flex flex-col items-center justify-center text-center">
        <AlertCircle size={40} className="text-red-500 dark:text-red-400 mb-4" />
        <h1 className="text-2xl font-bold font-outfit text-slate-900 dark:text-white mb-2">Something went wrong</h1>
        <p className="text-sm text-slate-500 dark:text-white/40 mb-6">{loadError}</p>
        <Link href="/auctions" className="px-6 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-500 text-white text-sm font-semibold transition-colors">
          Back to Auctions
        </Link>
      </div>
    )
  }

  if (auction === null) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-dark-900 pt-28 pb-20 section-wrap flex flex-col items-center justify-center text-center">
        <Gavel size={40} className="text-slate-400 dark:text-white/20 mb-4" />
        <h1 className="text-2xl font-bold font-outfit text-slate-900 dark:text-white mb-2">Auction not found</h1>
        <p className="text-sm text-slate-500 dark:text-white/40 mb-6">This auction may have been removed or the link is invalid.</p>
        <Link href="/auctions" className="px-6 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-500 text-white text-sm font-semibold transition-colors">
          Browse Live Auctions
        </Link>
      </div>
    )
  }

  const images = (auction.images ?? []).filter(isValidImageUrl)
  const safeIndex = images.length > 0 ? Math.min(imgIndex, images.length - 1) : 0
  const rawActiveImg = images[safeIndex] ?? FALLBACK_IMAGE
  const activeImg = brokenImages[rawActiveImg] ? FALLBACK_IMAGE : rawActiveImg
  const totalBids = auction.totalBids ?? 0
  const endMs = toMillis(auction.endTime)
  const isEnded = expired || auction.status === 'ended' || (endMs > 0 && endMs <= Date.now()) || endMs === 0
  const winner = isEnded && (auction.bids?.length ?? 0) > 0
    ? [...auction.bids].sort((a, b) => {
        if (b.amount !== a.amount) return b.amount - a.amount
        return toMillis(b.timestamp) - toMillis(a.timestamp)
      })[0]
    : null

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-dark-900 text-slate-900 dark:text-white pt-24 pb-20 transition-colors duration-200">
      <div className="section-wrap">

        {/* ── Breadcrumb ────────────────────────────────────────────────── */}
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-white/30 mb-6">
          <Link href="/auctions" className="hover:text-slate-800 dark:hover:text-white/60 transition-colors">Auctions</Link>
          <span>/</span>
          <span className="text-slate-700 dark:text-white/60 truncate max-w-xs">{auction.title}</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">

          {/* ── Left: Images ─────────────────────────────────────────────── */}
          <div>
            <div className="relative aspect-[4/3] rounded-2xl overflow-hidden border border-slate-200 dark:border-white/5 bg-slate-200 dark:bg-dark-700">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeImg}
                  initial={{ opacity: 0, scale: 1.04 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.3 }}
                  className="absolute inset-0"
                >
                  <Image
                    src={activeImg}
                    alt={auction.title}
                    fill
                    className="object-cover"
                    priority
                    unoptimized={shouldSkipOptimization(activeImg)}
                    onError={() => {
                      if (activeImg !== FALLBACK_IMAGE) {
                        setBrokenImages(prev => ({ ...prev, [activeImg]: true }))
                      }
                    }}
                    sizes="(max-width:1024px) 100vw, 50vw"
                  />
                </motion.div>
              </AnimatePresence>
              {/* Nav arrows */}
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous image"
                    onClick={() => setImgIndex(i => (i - 1 + images.length) % images.length)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/50 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/70 transition-all"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    aria-label="Next image"
                    onClick={() => setImgIndex(i => (i + 1) % images.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/50 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/70 transition-all"
                  >
                    <ChevronRight size={18} />
                  </button>
                </>
              )}
            </div>

            {/* Thumbnails */}
            {images.length > 1 && (
              <div className="flex gap-2 mt-3 overflow-x-auto pb-1">
                {images.map((img, i) => {
                  const thumbSrc = brokenImages[img] ? FALLBACK_IMAGE : img
                  return (
                    <button
                      key={`${img}-${i}`}
                      type="button"
                      aria-label={`View image ${i + 1}`}
                      onClick={() => setImgIndex(i)}
                      className={`relative w-16 h-12 shrink-0 rounded-lg overflow-hidden border-2 transition-all ${
                        safeIndex === i ? 'border-primary-500' : 'border-slate-200 dark:border-white/5 opacity-60 hover:opacity-90'
                      }`}
                    >
                      <Image
                        src={thumbSrc}
                        alt={`${auction.title} thumbnail ${i + 1}`}
                        fill
                        className="object-cover"
                        sizes="64px"
                        unoptimized={shouldSkipOptimization(thumbSrc)}
                        onError={() => {
                          if (thumbSrc !== FALLBACK_IMAGE) {
                            setBrokenImages(prev => ({ ...prev, [thumbSrc]: true }))
                          }
                        }}
                      />
                    </button>
                  )
                })}
              </div>
            )}

            {/* Description */}
            <div className="mt-6 p-5 rounded-2xl border border-slate-200 dark:border-white/5 bg-white dark:bg-dark-700/60 shadow-sm dark:shadow-none">
              <h3 className="font-semibold text-slate-900 dark:text-white mb-3 text-sm uppercase tracking-wider">Description</h3>
              <p className="text-sm text-slate-600 dark:text-white/50 leading-relaxed whitespace-pre-line">{auction.description}</p>

              <div className="mt-4 pt-4 border-t border-slate-200 dark:border-white/5 grid grid-cols-2 gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-white/40">
                  <Tag size={13} className="text-primary-600 dark:text-primary-400" />
                  <span>{auction.category}</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-white/40">
                  <Award size={13} className="text-accent-600 dark:text-accent-400" />
                  <span>{auction.condition}</span>
                </div>
              </div>
            </div>
          </div>

          {/* ── Right: Bid panel ─────────────────────────────────────────── */}
          <div className="space-y-5">
            {/* Title & category */}
            <div>
              <span className="text-xs font-semibold text-primary-600 dark:text-primary-400 uppercase tracking-wider">{auction.category}</span>
              <h1 className="text-2xl sm:text-3xl font-bold font-outfit text-slate-900 dark:text-white mt-1 leading-snug">
                {auction.title}
              </h1>
            </div>

            {/* Current bid */}
            <motion.div
              animate={pulse ? { scale: [1, 1.03, 1], backgroundColor: ['rgba(124,58,237,0.05)', 'rgba(124,58,237,0.2)', 'rgba(124,58,237,0.05)'] } : {}}
              className="rounded-2xl border border-slate-200 dark:border-white/5 bg-white dark:bg-dark-700/60 p-5 shadow-sm dark:shadow-none"
            >
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-xs text-slate-500 dark:text-white/40 uppercase tracking-wider mb-1">
                    {totalBids > 0 ? 'Current Bid' : 'Starting Bid'}
                  </p>
                  <p className="text-4xl font-bold font-outfit text-accent-600 dark:text-accent-400">
                    ₹{(auction.currentBid ?? 0).toLocaleString('en-IN')}
                  </p>
                  <p className="text-xs text-slate-400 dark:text-white/30 mt-1">
                    Started at ₹{(auction.startingPrice ?? 0).toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="text-right">
                  <div className="flex items-center gap-1 text-primary-600 dark:text-primary-400 text-sm font-semibold mb-1">
                    <TrendingUp size={14} />
                    {totalBids} bid{totalBids !== 1 ? 's' : ''}
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Timer */}
            <div className="rounded-2xl border border-slate-200 dark:border-white/5 bg-white dark:bg-dark-700/60 p-5 shadow-sm dark:shadow-none">
              <p className="text-xs text-slate-500 dark:text-white/40 uppercase tracking-wider mb-3">Time Remaining</p>
              {isEnded ? (
                <p className="text-red-500 dark:text-red-400 font-bold">⏱ Auction Ended</p>
              ) : (
                <Timer endTime={auction.endTime} onExpire={handleExpire} />
              )}
            </div>

            {/* Winner banner / Ended with no bids */}
            {winner ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="rounded-2xl border border-accent-500/30 bg-accent-500/10 p-5 text-center"
              >
                <p className="text-2xl mb-1">🏆</p>
                <p className="font-bold text-accent-600 dark:text-accent-400">Auction Ended!</p>
                <p className="text-sm text-slate-600 dark:text-white/50 mt-1">
                  Won by <span className="font-mono text-slate-800 dark:text-white/70">{winner.userEmail}</span>
                </p>
                <p className="text-xl font-bold text-accent-600 dark:text-accent-400 mt-1">
                  ₹{winner.amount.toLocaleString('en-IN')}
                </p>
              </motion.div>
            ) : isEnded ? (
              <div className="rounded-2xl border border-slate-200 dark:border-white/5 bg-white dark:bg-dark-700/60 p-5 text-center">
                <p className="text-slate-600 dark:text-white/50 font-semibold">⏱ This auction has ended</p>
                <p className="text-xs text-slate-400 dark:text-white/30 mt-1">No bids were placed on this listing.</p>
              </div>
            ) : null}

            {/* BidBox */}
            {!isEnded && <BidBox auction={auction} />}

            {/* Bid History */}
            <BidHistory bids={auction.bids ?? []} />
          </div>
        </div>
      </div>
    </div>
  )
}
