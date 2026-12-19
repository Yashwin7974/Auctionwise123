'use client'

import { useEffect, useMemo, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { TrendingUp, Clock } from 'lucide-react'
import type { Bid } from '@/lib/db'
import { toMillis, type TimestampLike } from './Timer'

interface Props {
  bids: Array<Omit<Bid, 'timestamp'> & { timestamp: TimestampLike }>
}

function formatTimestamp(ts: TimestampLike) {
  const ms = toMillis(ts)
  if (!ms) return '—'
  const d = new Date(ms)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('en-IN', {
    day:    'numeric',
    month:  'short',
    hour:   '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export default function BidHistory({ bids }: Props) {
  const listRef   = useRef<HTMLDivElement>(null)
  const prevCount = useRef(0)

  const safeBids = useMemo(() => (Array.isArray(bids) ? bids : []), [bids])

  // Highest amount first, newest first on ties
  const sorted = useMemo(
    () =>
      [...safeBids].sort(
        (a, b) => (b.amount ?? 0) - (a.amount ?? 0) || toMillis(b.timestamp) - toMillis(a.timestamp),
      ),
    [safeBids],
  )

  // Auto-scroll to top on new bid
  useEffect(() => {
    if (prevCount.current > 0 && sorted.length > prevCount.current && listRef.current) {
      listRef.current.scrollTop = 0
    }
    prevCount.current = sorted.length
  }, [sorted.length])

  if (sorted.length === 0) {
    return (
      <div className="rounded-xl border border-gray-200 dark:border-white/5 bg-gray-50 dark:bg-dark-600/40 p-6 text-center">
        <TrendingUp size={28} className="mx-auto mb-2 text-gray-300 dark:text-white/20" />
        <p className="text-gray-500 dark:text-white/40 text-sm">No bids yet — be the first!</p>
      </div>
    )
  }

  return (
    <div
      ref={listRef}
      className="rounded-xl border border-gray-200 dark:border-white/5 bg-white dark:bg-dark-600/40 overflow-y-auto"
      style={{ maxHeight: 320 }}
    >
      <div className="sticky top-0 z-10 px-4 py-2 border-b border-gray-200 dark:border-white/5 bg-white/95 dark:bg-dark-600/95 flex items-center justify-between">
        <span className="text-xs font-semibold text-gray-600 dark:text-white/60 uppercase tracking-wider">Bid History</span>
        <span className="text-xs text-amber-600 dark:text-accent-400 font-bold">
          {sorted.length} bid{sorted.length !== 1 ? 's' : ''}
        </span>
      </div>
      <AnimatePresence initial={false}>
        {sorted.map((bid, i) => {
          const tsMs  = toMillis(bid.timestamp)
          const email = bid.userEmail || 'Anonymous'
          const amt   = Number(bid.amount ?? 0)
          return (
            <motion.div
              key={`${bid.userId}-${amt}-${tsMs}`}
              initial={{ opacity: 0, x: -20, backgroundColor: 'rgba(124,58,237,0.25)' }}
              animate={{ opacity: 1, x: 0, backgroundColor: 'rgba(0,0,0,0)' }}
              transition={{ duration: 0.25 }}
              className={`
                flex items-center justify-between px-4 py-3
                border-b border-gray-100 dark:border-white/5 last:border-0
                ${i === 0 ? 'bg-primary-500/5' : ''}
              `}
            >
              <div className="flex items-center gap-3 min-w-0">
                {/* Avatar initial */}
                <div className="w-7 h-7 rounded-full bg-primary-500/15 dark:bg-primary-600/40 flex items-center justify-center text-xs font-bold text-primary-600 dark:text-primary-300 shrink-0">
                  {email[0]?.toUpperCase() ?? '?'}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-mono text-gray-700 dark:text-white/70 truncate">{email}</p>
                  <div className="flex items-center gap-1 text-[10px] text-gray-400 dark:text-white/30 mt-0.5">
                    <Clock size={9} />
                    {formatTimestamp(bid.timestamp)}
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0 ml-3">
                <p className={`font-bold text-sm font-mono ${i === 0 ? 'text-amber-600 dark:text-accent-400' : 'text-gray-600 dark:text-white/60'}`}>
                  ₹{amt.toLocaleString('en-IN')}
                </p>
                {i === 0 && <p className="text-[10px] text-primary-600 dark:text-primary-400 font-semibold">Highest</p>}
              </div>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
