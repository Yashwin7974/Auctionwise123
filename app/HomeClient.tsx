'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { useAuth } from '@/components/AuthProvider'
import { ArrowRight, Shield, Zap, Trophy, TrendingUp, Users } from 'lucide-react'
import { subscribeToAuctions, type Auction } from '@/lib/db'
import AuctionCard, { AuctionCardSkeleton } from '@/components/AuctionCard'
import { toMillis } from '@/components/Timer'

// ── Zero-filter radial-gradient orbs bg ───────────────────────────────────────
function HeroBackground() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      <div
        className="absolute top-[10%] left-[12%] w-[38rem] h-[38rem] rounded-full opacity-90 dark:opacity-100"
        style={{ background: 'radial-gradient(circle, rgba(124,58,237,0.2) 0%, rgba(124,58,237,0.06) 40%, transparent 70%)' }}
      />
      <div
        className="absolute bottom-[10%] right-[12%] w-[32rem] h-[32rem] rounded-full"
        style={{ background: 'radial-gradient(circle, rgba(245,158,11,0.12) 0%, rgba(245,158,11,0.03) 45%, transparent 70%)' }}
      />
      <div
        className="absolute top-[42%] right-[24%] w-[26rem] h-[26rem] rounded-full"
        style={{ background: 'radial-gradient(circle, rgba(91,33,182,0.18) 0%, transparent 68%)' }}
      />
      {/* Grid lines */}
      <div
        className="absolute inset-0 opacity-[0.06] dark:opacity-[0.04]"
        style={{
          backgroundImage:
            'linear-gradient(currentColor 1px,transparent 1px),linear-gradient(90deg,currentColor 1px,transparent 1px)',
          backgroundSize: '64px 64px',
        }}
      />
    </div>
  )
}

const HOW_IT_WORKS = [
  { step: '01', title: 'Browse Auctions', desc: 'Explore hundreds of verified items across multiple categories — electronics, luxury, fashion & more.' },
  { step: '02', title: 'Place Your Bid',  desc: 'Register for free and bid in seconds. Watch real-time updates as others compete for the same item.' },
  { step: '03', title: 'Win & Checkout',  desc: 'Highest bidder when the timer hits zero wins. Secure payment and fast delivery guaranteed.' },
]

export default function HomeClient({ initialAuctions }: { initialAuctions: Auction[] }) {
  const { user, loading: authLoading } = useAuth()
  const [auctions, setAuctions] = useState<Auction[]>(initialAuctions)
  const [loading,  setLoading]  = useState(initialAuctions.length === 0)
  const [error,    setError]    = useState<string | null>(null)

  useEffect(() => {
    const unsub = subscribeToAuctions(
      data => {
        setAuctions(data)
        setError(null)
        setLoading(false)
      },
      () => {
        setError(prev => (initialAuctions.length > 0 ? prev : 'Unable to load auctions right now. Please try again later.'))
        setLoading(false)
      },
    )
    return unsub
  }, [initialAuctions.length])

  const now      = Date.now()
  const active   = auctions.filter(a => a.status !== 'ended' && toMillis(a.endTime) > now)
  const featured = [...active].sort((a, b) => (b.totalBids ?? 0) - (a.totalBids ?? 0)).slice(0, 3)
  const trending = [...active]
    .sort((a, b) => (toMillis(a.endTime) || Infinity) - (toMillis(b.endTime) || Infinity))
    .slice(0, 3)

  const stats = [
    { label: 'Active Auctions', value: loading ? '—' : String(active.length), icon: Trophy },
    { label: 'Happy Bidders',   value: '1K+',                                  icon: Users },
    { label: 'Avg. Savings',    value: '40%',                                  icon: TrendingUp },
  ]

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-dark-900 text-slate-900 dark:text-white transition-colors duration-150">

      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section className="relative min-h-screen flex items-center justify-center overflow-hidden pt-16">
        <HeroBackground />
        <div className="relative section-wrap text-center py-24">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
          >
            {/* Badge */}
            <div className="inline-flex items-center gap-2 bg-primary-500/10 border border-primary-500/20 rounded-full px-4 py-1.5 mb-6">
              <Zap size={13} className="text-accent-500 dark:text-accent-400" />
              <span className="text-xs font-semibold text-primary-700 dark:text-primary-300 tracking-wider uppercase">Live Auctions • Real-Time Bidding</span>
            </div>

            {/* Headline */}
            <h1 className="text-5xl sm:text-6xl lg:text-7xl font-bold font-outfit leading-tight mb-6">
              <span className="gradient-text">Bid Smart,</span>
              <br />
              <span className="text-slate-900 dark:text-white">Win Big with </span>
              <span className="bg-gradient-to-r from-primary-600 to-accent-500 dark:from-primary-400 dark:to-accent-400 bg-clip-text text-transparent">AuctionWise</span>
            </h1>

            <p className="text-lg text-slate-600 dark:text-white/50 max-w-2xl mx-auto mb-10 leading-relaxed">
              India&apos;s most trusted real-time auction platform. Discover premium items, place live bids, and win incredible deals — all with complete transparency.
            </p>

            {/* CTAs */}
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/auctions"
                className="inline-flex items-center justify-center gap-2 bg-gradient-to-r from-primary-600 to-primary-500 hover:from-primary-500 hover:to-primary-400 text-white font-semibold px-8 py-4 rounded-2xl shadow-xl shadow-primary-500/30 transition-all hover:scale-[1.03] active:scale-[0.97] text-base"
              >
                Explore Auctions <ArrowRight size={18} />
              </Link>
              {!authLoading && !user && (
                <Link
                  href="/signup"
                  className="inline-flex items-center justify-center gap-2 bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10 border border-slate-200 dark:border-white/10 dark:hover:border-white/20 text-slate-900 dark:text-white font-semibold px-8 py-4 rounded-2xl transition-all hover:scale-[1.03] active:scale-[0.97] text-base backdrop-blur-sm"
                >
                  Start for Free
                </Link>
              )}
            </div>

            {/* Stats */}
            <div className="flex flex-wrap justify-center gap-8 mt-16">
              {stats.map(({ label, value, icon: Icon }) => (
                <div key={label} className="text-center">
                  <div className="flex items-center justify-center gap-2 mb-1">
                    <Icon size={16} className="text-primary-600 dark:text-primary-400" />
                    <span className="text-3xl font-bold font-outfit text-slate-900 dark:text-white" suppressHydrationWarning>
                      {value}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-white/40 uppercase tracking-widest">{label}</p>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── Featured Auctions ─────────────────────────────────────────────── */}
      <section className="py-20 section-wrap">
        <div className="flex items-end justify-between mb-10">
          <div>
            <p className="text-xs text-primary-600 dark:text-primary-400 uppercase tracking-widest font-semibold mb-2">Top Picks</p>
            <h2 className="text-3xl font-bold font-outfit text-slate-900 dark:text-white">Featured Auctions</h2>
          </div>
          <Link href="/auctions" className="text-sm text-slate-500 hover:text-primary-600 dark:text-white/50 dark:hover:text-primary-400 transition-colors flex items-center gap-1">
            View all <ArrowRight size={14} />
          </Link>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {loading
            ? Array(3).fill(0).map((_, i) => <AuctionCardSkeleton key={i} />)
            : error && featured.length === 0
              ? (
                <div className="col-span-full text-center py-16">
                  <p className="text-red-500 dark:text-red-400 font-medium">{error}</p>
                </div>
              )
              : featured.length > 0
                ? featured.map((a, i) => <AuctionCard key={a.id} auction={a} index={i} />)
                : (
                  <div className="col-span-full text-center py-16">
                    <p className="text-slate-500 dark:text-white/30">No active auctions yet.</p>
                    <p className="text-slate-400 dark:text-white/20 text-sm mt-1">Check back soon for new live listings.</p>
                  </div>
                )
          }
        </div>
      </section>

      {/* ── Trending (Ending Soon) ─────────────────────────────────────────── */}
      {!loading && trending.length > 0 && (
        <section className="py-20 section-wrap">
          <div className="flex items-end justify-between mb-10">
            <div>
              <p className="text-xs text-accent-600 dark:text-accent-400 uppercase tracking-widest font-semibold mb-2">⚡ Ending Soon</p>
              <h2 className="text-3xl font-bold font-outfit text-slate-900 dark:text-white">Trending Auctions</h2>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {trending.map((a, i) => <AuctionCard key={a.id} auction={a} index={i} />)}
          </div>
        </section>
      )}

      {/* ── How It Works ──────────────────────────────────────────────────── */}
      <section className="py-24 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-primary-500/5 dark:via-primary-900/10 to-transparent pointer-events-none" />
        <div className="section-wrap relative">
          <div className="text-center mb-16">
            <p className="text-xs text-primary-600 dark:text-primary-400 uppercase tracking-widest font-semibold mb-2">Simple &amp; Transparent</p>
            <h2 className="text-3xl font-bold font-outfit text-slate-900 dark:text-white">How It Works</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {HOW_IT_WORKS.map((item, i) => (
              <motion.div
                key={item.step}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.25, delay: i * 0.06 }}
                className="relative p-8 rounded-2xl border border-slate-200 dark:border-white/5 bg-white/80 dark:bg-dark-700/50 backdrop-blur-sm shadow-sm dark:shadow-none"
              >
                <div className="text-6xl font-bold font-outfit text-primary-500/15 dark:text-primary-500/10 mb-4 leading-none">{item.step}</div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-3">{item.title}</h3>
                <p className="text-sm text-slate-600 dark:text-white/40 leading-relaxed">{item.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Trust Banner ──────────────────────────────────────────────────── */}
      <section className="py-16 section-wrap">
        <div className="rounded-2xl border border-primary-500/20 bg-gradient-to-r from-primary-500/10 to-white dark:from-primary-900/30 dark:to-dark-700/50 backdrop-blur-sm p-10 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <Shield size={40} className="text-primary-600 dark:text-primary-400 shrink-0" />
            <div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white font-outfit">100% Secure &amp; Transparent</h3>
              <p className="text-sm text-slate-600 dark:text-white/50 mt-1">All bids are recorded in real-time. No hidden fees, no shill bidding.</p>
            </div>
          </div>
          {!authLoading && !user && (
            <Link
              href="/signup"
              className="shrink-0 bg-primary-600 hover:bg-primary-500 text-white font-semibold px-8 py-3 rounded-xl transition-all hover:scale-[1.03] shadow-lg shadow-primary-500/20 text-sm"
            >
              Create Free Account
            </Link>
          )}
        </div>
      </section>

      {/* ── Footer ────────────────────────────────────────────────────────── */}
      <footer className="border-t border-slate-200 dark:border-white/5 py-10 section-wrap">
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-sm text-slate-500 dark:text-white/30" suppressHydrationWarning>
            © {new Date().getFullYear()} AuctionWise. All rights reserved.
          </p>
          <div className="flex gap-6 text-sm text-slate-500 dark:text-white/30">
            <Link href="/auctions" className="hover:text-slate-900 dark:hover:text-white/60 transition-colors">Auctions</Link>
            {user ? (
              <Link href="/dashboard" className="hover:text-slate-900 dark:hover:text-white/60 transition-colors">Dashboard</Link>
            ) : (
              <>
                <Link href="/login"  className="hover:text-slate-900 dark:hover:text-white/60 transition-colors">Login</Link>
                <Link href="/signup" className="hover:text-slate-900 dark:hover:text-white/60 transition-colors">Sign Up</Link>
              </>
            )}
          </div>
        </div>
      </footer>
    </div>
  )
}
