'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { Gavel, Loader2, AlertCircle } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from './AuthProvider'
import { getIdToken } from '@/lib/auth'
import type { Auction, Bid } from '@/lib/db'
import { toMillis, type TimestampLike } from './Timer'

type AuctionProp = Omit<Auction, 'endTime' | 'createdAt' | 'bids'> & {
  endTime:    TimestampLike
  createdAt?: TimestampLike
  bids?:      Array<Omit<Bid, 'timestamp'> & { timestamp: TimestampLike }>
}

interface Props {
  auction:   AuctionProp
  disabled?: boolean
}

export default function BidBox({ auction, disabled = false }: Props) {
  const { user, loading: authLoading } = useAuth()
  const [amount, setAmount]            = useState<string>('')
  const [loading, setLoading]          = useState(false)
  const endMs                          = toMillis(auction.endTime)
  const [expired, setExpired]          = useState(auction.status === 'ended')

  useEffect(() => {
    const check = () => auction.status === 'ended' || (endMs > 0 && endMs <= Date.now())
    if (check()) {
      setExpired(true)
      return
    }
    setExpired(false)
    if (endMs <= 0) return

    const remaining = endMs - Date.now()
    // Cap timeout delay at 2^31 - 1 ms to prevent instant overflow firing
    const MAX_DELAY = 2_147_483_647
    if (remaining > MAX_DELAY) return
    const timer = setTimeout(() => setExpired(true), remaining)
    return () => clearTimeout(timer)
  }, [auction.status, endMs])

  const currentBid = Number(auction.currentBid ?? auction.startingPrice ?? 0)
  const minBid     = currentBid + 1
  const isOwner    = Boolean(user && auction.createdBy && user.uid === auction.createdBy)
  const isEnded    = expired || disabled || auction.status === 'ended'

  async function handleBid(e: React.FormEvent) {
    e.preventDefault()
    if (!user) {
      toast.error('Please log in to place a bid')
      return
    }
    if (isOwner) {
      toast.error('You cannot bid on your own auction')
      return
    }
    if (isEnded || (endMs > 0 && endMs <= Date.now())) {
      setExpired(true)
      toast.error('This auction has already ended')
      return
    }

    const trimmed   = amount.trim()
    const bidAmount = Number(trimmed)
    if (!trimmed || !Number.isFinite(bidAmount) || !Number.isInteger(bidAmount) || bidAmount < minBid) {
      toast.error(`Enter a whole rupee amount of at least ₹${minBid.toLocaleString('en-IN')}`)
      return
    }

    setLoading(true)
    try {
      const token = await getIdToken()
      if (!token) {
        toast.error('Your session expired — please log in again')
        return
      }

      const res = await fetch('/api/place-bid', {
        method:  'POST',
        headers: {
          'Content-Type':  'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ auctionId: auction.id, amount: bidAmount }),
      })

      const data = await res.json().catch(() => ({} as { error?: string }))

      if (!res.ok) {
        toast.error(data.error ?? 'Bid failed — please try again')
      } else {
        toast.success(`🎉 Bid of ₹${bidAmount.toLocaleString('en-IN')} placed!`)
        setAmount('')
      }
    } catch {
      toast.error('Network error — please try again')
    } finally {
      setLoading(false)
    }
  }

  if (isEnded) {
    return (
      <div className="rounded-2xl border border-gray-200 dark:border-white/5 bg-gray-100 dark:bg-dark-600/60 p-5 text-center">
        <p className="text-gray-600 dark:text-white/50 font-semibold">⏱ This auction has ended</p>
        {(auction.bids?.length ?? 0) > 0 && (
          <p className="text-amber-600 dark:text-accent-400 font-bold mt-1">
            Winning bid: ₹{currentBid.toLocaleString('en-IN')}
          </p>
        )}
      </div>
    )
  }

  if (authLoading) {
    return (
      <div className="rounded-2xl border border-gray-200 dark:border-white/5 bg-gray-50 dark:bg-dark-600/60 p-5 flex items-center justify-center gap-2 text-sm text-gray-500 dark:text-white/40">
        <Loader2 size={16} className="animate-spin text-primary-400" />
        Checking account...
      </div>
    )
  }

  if (!user) {
    return (
      <div className="rounded-2xl border border-primary-500/20 bg-primary-500/5 p-5 text-center">
        <AlertCircle className="mx-auto mb-2 text-primary-500 dark:text-primary-400" size={24} />
        <p className="text-gray-700 dark:text-white/70 text-sm mb-3">Log in to place a bid on this item</p>
        <Link
          href="/login"
          className="inline-block bg-primary-600 hover:bg-primary-500 text-white font-semibold px-6 py-2 rounded-xl transition-colors text-sm"
        >
          Log In to Bid
        </Link>
      </div>
    )
  }

  if (isOwner) {
    return (
      <div className="rounded-2xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-dark-600/60 p-5 text-center">
        <AlertCircle className="mx-auto mb-2 text-amber-500 dark:text-accent-400" size={22} />
        <p className="text-gray-700 dark:text-white/70 text-sm font-medium">This is your listing</p>
        <p className="text-gray-500 dark:text-white/40 text-xs mt-1">You cannot place bids on your own auction.</p>
      </div>
    )
  }

  return (
    <motion.div
      className="rounded-2xl border border-primary-500/20 bg-white dark:bg-dark-600/80 p-5 shadow-sm dark:shadow-none"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <h3 className="font-semibold text-gray-900 dark:text-white mb-1">Place Your Bid</h3>
      <p className="text-xs text-gray-500 dark:text-white/40 mb-4">
        Minimum bid: <span className="text-amber-600 dark:text-accent-400 font-semibold">₹{minBid.toLocaleString('en-IN')}</span>
      </p>

      <form onSubmit={handleBid} className="space-y-3" noValidate>
        <div className="relative">
          <label htmlFor={`bid-input-${auction.id}`} className="sr-only">Bid amount in rupees</label>
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-amber-600 dark:text-accent-400 font-bold text-sm">₹</span>
          <input
            id={`bid-input-${auction.id}`}
            type="number"
            inputMode="numeric"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            min={minBid}
            step={1}
            placeholder={minBid.toLocaleString('en-IN')}
            className="
              w-full pl-8 pr-4 py-3 rounded-xl
              bg-gray-50 dark:bg-dark-500/80 border border-gray-200 dark:border-white/10
              text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-white/20
              focus:outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500/50
              transition-all text-sm font-mono
            "
            disabled={loading}
          />
        </div>

        {/* Quick bid buttons */}
        <div className="flex gap-2">
          {[500, 1000, 5000].map(add => (
            <button
              key={add}
              type="button"
              disabled={loading}
              onClick={() => setAmount(String(currentBid + add))}
              className="flex-1 py-1.5 rounded-lg text-xs font-semibold bg-gray-100 dark:bg-white/5 hover:bg-primary-500/15 dark:hover:bg-primary-500/20 text-gray-700 dark:text-white/60 hover:text-primary-600 dark:hover:text-primary-300 border border-gray-200 dark:border-white/5 hover:border-primary-500/30 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              +₹{add.toLocaleString('en-IN')}
            </button>
          ))}
        </div>

        <motion.button
          type="submit"
          disabled={loading}
          whileHover={{ scale: loading ? 1 : 1.02 }}
          whileTap={{ scale: loading ? 1 : 0.98 }}
          className="
            w-full py-3 rounded-xl font-bold text-sm
            bg-gradient-to-r from-primary-600 to-primary-500
            hover:from-primary-500 hover:to-primary-400
            text-white shadow-lg shadow-primary-500/20
            disabled:opacity-50 disabled:cursor-not-allowed
            transition-all duration-200 flex items-center justify-center gap-2
          "
        >
          {loading ? (
            <><Loader2 size={16} className="animate-spin" /> Placing Bid...</>
          ) : (
            <><Gavel size={16} /> Place Bid</>
          )}
        </motion.button>
      </form>
    </motion.div>
  )
}
