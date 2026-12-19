'use client'

import { useEffect, useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { subscribeToAuctions, type Auction } from '@/lib/db'
import AuctionCard, { AuctionCardSkeleton } from '@/components/AuctionCard'
import { toMillis } from '@/components/Timer'

const BASE_CATEGORIES = ['All', 'Electronics', 'Computers', 'Fashion', 'Luxury', 'Photography', 'Gaming', 'Other']
const SORT_OPTIONS = [
  { value: 'ending',  label: 'Ending Soon' },
  { value: 'highest', label: 'Highest Bid' },
  { value: 'newest',  label: 'Newest First' },
  { value: 'lowest',  label: 'Lowest Starting Price' },
]

export default function AuctionsClient({ initialAuctions }: { initialAuctions: Auction[] }) {
  const [auctions,       setAuctions]       = useState<Auction[]>(initialAuctions)
  const [loading,        setLoading]        = useState(initialAuctions.length === 0)
  const [error,          setError]          = useState<string | null>(null)
  const [search,         setSearch]         = useState('')
  const [category,       setCategory]       = useState('All')
  const [sortBy,         setSortBy]         = useState('ending')
  const [maxPriceFilter, setMaxPriceFilter] = useState<number | null>(null)
  const [showFilter,     setShowFilter]     = useState(false)
  const [showEnded,      setShowEnded]      = useState(false)

  useEffect(() => {
    const unsub = subscribeToAuctions(
      data => {
        setAuctions(data)
        setError(null)
        setLoading(false)
      },
      () => {
        setError(prev => (initialAuctions.length > 0 ? prev : 'Failed to load auctions. Please check your connection and refresh.'))
        setLoading(false)
      },
    )
    return unsub
  }, [initialAuctions.length])

  const categories = useMemo(() => {
    const set = new Set(BASE_CATEGORIES)
    for (const a of auctions) {
      if (a.category?.trim()) set.add(a.category.trim())
    }
    return Array.from(set)
  }, [auctions])

  const priceCeiling = useMemo(() => {
    const highest = auctions.reduce((max, a) => Math.max(max, a.currentBid ?? 0), 0)
    return Math.max(200000, Math.ceil(highest / 10000) * 10000)
  }, [auctions])

  const sliderValue = maxPriceFilter === null ? priceCeiling : Math.min(maxPriceFilter, priceCeiling)
  const sliderStep = priceCeiling > 500000 ? 10000 : 1000

  const filtered = useMemo(() => {
    const now = Date.now()
    let list = [...auctions]

    // Active/ended filter
    if (!showEnded) {
      list = list.filter(a => a.status !== 'ended' && toMillis(a.endTime) > now)
    }

    // Category
    if (category !== 'All') list = list.filter(a => a.category === category)

    // Max price (only filter when user sets a limit below ceiling)
    if (maxPriceFilter !== null) {
      list = list.filter(a => (a.currentBid ?? 0) <= maxPriceFilter)
    }

    // Search
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      list = list.filter(a =>
        (a.title ?? '').toLowerCase().includes(q) ||
        (a.description ?? '').toLowerCase().includes(q) ||
        (a.category ?? '').toLowerCase().includes(q),
      )
    }

    // Sort
    switch (sortBy) {
      case 'highest': list.sort((a, b) => (b.currentBid ?? 0) - (a.currentBid ?? 0)); break
      case 'newest':  list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)); break
      case 'lowest':  list.sort((a, b) => (a.startingPrice ?? 0) - (b.startingPrice ?? 0)); break
      default:        list.sort((a, b) => (toMillis(a.endTime) || Infinity) - (toMillis(b.endTime) || Infinity)); break
    }

    return list
  }, [auctions, category, sortBy, maxPriceFilter, search, showEnded])

  function clearFilters() {
    setSearch('')
    setCategory('All')
    setSortBy('ending')
    setMaxPriceFilter(null)
    setShowEnded(false)
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-dark-900 text-slate-900 dark:text-white pt-24 pb-20 transition-colors duration-150">
      <div className="section-wrap">

        {/* ── Header ──────────────────────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="mb-10"
        >
          <p className="text-xs text-primary-600 dark:text-primary-400 uppercase tracking-widest font-semibold mb-2">All Items</p>
          <h1 className="text-4xl font-bold font-outfit text-slate-900 dark:text-white mb-1">Live Auctions</h1>
          <p className="text-slate-500 dark:text-white/40 text-sm" suppressHydrationWarning>
            {loading ? 'Loading...' : `${filtered.length} item${filtered.length !== 1 ? 's' : ''} found`}
          </p>
        </motion.div>

        {/* ── Search + Filter bar ──────────────────────────────────────────── */}
        <div className="flex flex-col sm:flex-row gap-3 mb-6">
          {/* Search */}
          <div className="relative flex-1">
            <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 dark:text-white/30" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search auctions..."
              aria-label="Search auctions"
              className="w-full pl-10 pr-10 py-3 rounded-xl bg-white dark:bg-dark-700 border border-slate-200 dark:border-white/5 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-white/20 focus:outline-none focus:border-primary-500/50 text-sm transition-all"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:text-white/30 dark:hover:text-white"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Sort */}
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value)}
            aria-label="Sort auctions"
            className="px-4 py-3 rounded-xl bg-white dark:bg-dark-700 border border-slate-200 dark:border-white/5 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-primary-500/50 min-w-[160px]"
          >
            {SORT_OPTIONS.map(o => (
              <option key={o.value} value={o.value} className="bg-white text-slate-900 dark:bg-dark-700 dark:text-white">
                {o.label}
              </option>
            ))}
          </select>

          {/* Filter toggle */}
          <button
            type="button"
            onClick={() => setShowFilter(v => !v)}
            className={`flex items-center gap-2 px-4 py-3 rounded-xl border text-sm font-medium transition-all ${showFilter ? 'bg-primary-600/15 dark:bg-primary-600/20 border-primary-500/40 text-primary-700 dark:text-primary-300' : 'bg-white dark:bg-dark-700 border-slate-200 dark:border-white/5 text-slate-600 dark:text-white/50 hover:text-slate-900 dark:hover:text-white'}`}
          >
            <SlidersHorizontal size={16} /> Filters
          </button>
        </div>

        {/* ── Expandable filter panel ──────────────────────────────────────── */}
        <AnimatePresence initial={false}>
          {showFilter && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden mb-6"
            >
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-white/5 bg-white/90 dark:bg-dark-700/60 space-y-5">
                {/* Category pills */}
                <div>
                  <p className="text-xs text-slate-500 dark:text-white/40 uppercase tracking-wider mb-3">Category</p>
                  <div className="flex flex-wrap gap-2">
                    {categories.map(c => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setCategory(c)}
                        className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                          category === c
                            ? 'bg-primary-600 text-white shadow-lg shadow-primary-500/20'
                            : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-white/50 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Max price */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-xs text-slate-500 dark:text-white/40 uppercase tracking-wider">
                      Max Bid:{' '}
                      <span className="text-accent-600 dark:text-accent-400 font-bold">
                        {maxPriceFilter === null ? 'Any price' : `₹${sliderValue.toLocaleString('en-IN')}`}
                      </span>
                    </p>
                    {maxPriceFilter !== null && (
                      <button
                        type="button"
                        onClick={() => setMaxPriceFilter(null)}
                        className="text-xs text-primary-600 dark:text-primary-400 hover:underline"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  <input
                    type="range"
                    min={1000}
                    max={priceCeiling}
                    step={sliderStep}
                    value={sliderValue}
                    onChange={e => {
                      const val = Number(e.target.value)
                      setMaxPriceFilter(val >= priceCeiling ? null : val)
                    }}
                    className="w-full accent-primary-500 cursor-pointer"
                    aria-label="Maximum bid price"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 dark:text-white/20 mt-1">
                    <span>₹1,000</span>
                    <span>₹{priceCeiling.toLocaleString('en-IN')}+</span>
                  </div>
                </div>

                {/* Show ended toggle */}
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showEnded}
                    aria-label="Show ended auctions"
                    onClick={() => setShowEnded(v => !v)}
                    className={`relative w-10 h-5 rounded-full transition-colors ${showEnded ? 'bg-primary-600' : 'bg-slate-300 dark:bg-white/10'}`}
                  >
                    <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${showEnded ? 'translate-x-5' : ''}`} />
                  </button>
                  <span className="text-sm text-slate-600 dark:text-white/50">Show ended auctions</span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Category pills (quick) ───────────────────────────────────────── */}
        {!showFilter && (
          <div className="flex gap-2 mb-8 overflow-x-auto pb-1 scrollbar-hide">
            {categories.map(c => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`shrink-0 px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                  category === c
                    ? 'bg-primary-600 text-white'
                    : 'bg-slate-200/70 dark:bg-white/5 text-slate-600 dark:text-white/50 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        )}

        {/* ── Grid ─────────────────────────────────────────────────────────── */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array(6).fill(0).map((_, i) => <AuctionCardSkeleton key={i} />)}
          </div>
        ) : error && filtered.length === 0 ? (
          <div className="py-24 text-center">
            <p className="text-red-500 dark:text-red-400 font-semibold text-lg">{error}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 px-6 py-2 rounded-xl bg-primary-600/15 dark:bg-primary-600/20 border border-primary-500/30 text-primary-700 dark:text-primary-400 text-sm hover:bg-primary-600/25 dark:hover:bg-primary-600/30 transition-colors"
            >
              Retry
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-24 text-center">
            <p className="text-5xl mb-4">🔍</p>
            <p className="text-slate-700 dark:text-white/50 font-semibold text-lg">No auctions match your filters</p>
            <p className="text-slate-500 dark:text-white/30 text-sm mt-2">Try adjusting your search or filters</p>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-6 px-6 py-2 rounded-xl bg-primary-600/15 dark:bg-primary-600/20 border border-primary-500/30 text-primary-700 dark:text-primary-400 text-sm hover:bg-primary-600/25 dark:hover:bg-primary-600/30 transition-colors"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((a, i) => <AuctionCard key={a.id} auction={a} index={i} />)}
          </div>
        )}
      </div>
    </div>
  )
}
