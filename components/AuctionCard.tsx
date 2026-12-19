'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { TrendingUp, Tag, Gavel } from 'lucide-react'
import type { Auction, Bid } from '@/lib/db'
import Timer, { toMillis, type TimestampLike } from './Timer'

const CATEGORY_COLORS: Record<string, string> = {
  Electronics: 'bg-blue-500/15 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300',
  Computers:   'bg-cyan-500/15 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300',
  Fashion:     'bg-pink-500/15 text-pink-700 dark:bg-pink-500/20 dark:text-pink-300',
  Luxury:      'bg-amber-500/15 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  Photography: 'bg-green-500/15 text-green-700 dark:bg-green-500/20 dark:text-green-300',
  Gaming:      'bg-purple-500/15 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300',
}

const OPTIMIZED_HOSTS = new Set([
  'images.unsplash.com',
  'plus.unsplash.com',
  'firebasestorage.googleapis.com',
  'lh3.googleusercontent.com',
])

function resolveImage(raw?: string): { src: string; unoptimized: boolean } | null {
  const trimmed = raw?.trim()
  if (!trimmed) return null
  if (trimmed.toLowerCase().startsWith('data:')) return null
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return { src: trimmed, unoptimized: false }
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    if (parsed.pathname.startsWith('/imgres') && /(^|\.)google\./i.test(parsed.hostname)) return null
    return { src: trimmed, unoptimized: !OPTIMIZED_HOSTS.has(parsed.hostname) }
  } catch {
    return null
  }
}

type AuctionProp = Omit<Auction, 'endTime' | 'createdAt' | 'bids'> & {
  endTime:    TimestampLike
  createdAt?: TimestampLike
  bids?:      Array<Omit<Bid, 'timestamp'> & { timestamp: TimestampLike }>
}

interface Props {
  auction: AuctionProp
  index?:  number
}

export default function AuctionCard({ auction, index = 0 }: Props) {
  const rawImg      = auction.images?.find(url => typeof url === 'string' && url.trim().length > 0)
  const resolvedImg = resolveImage(rawImg)
  const [imgFailed, setImgFailed] = useState(false)

  const endMs       = toMillis(auction.endTime)
  const [isExpired, setIsExpired] = useState(auction.status === 'ended')

  useEffect(() => {
    setImgFailed(false)
  }, [rawImg])

  useEffect(() => {
    setIsExpired(auction.status === 'ended' || (endMs > 0 && endMs <= Date.now()))
  }, [auction.status, endMs])

  const catColor      = CATEGORY_COLORS[auction.category] ?? 'bg-gray-500/15 text-gray-700 dark:bg-gray-500/20 dark:text-gray-300'
  const startingPrice = Number(auction.startingPrice ?? 0)
  const currentBid    = Number(auction.currentBid ?? startingPrice)
  const bidCount      = auction.totalBids ?? auction.bids?.length ?? 0
  const priceDiff     = currentBid - startingPrice
  const isHot         = bidCount > 3 || priceDiff > 5000

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: Math.min(index * 0.03, 0.15) }}
      whileHover={{ y: -3, transition: { duration: 0.15 } }}
    >
      <Link href={`/auctions/${auction.id}`} className="block group">
        <div className="
          relative rounded-2xl overflow-hidden
          border border-gray-200 dark:border-white/5
          bg-white dark:bg-dark-700
          shadow-lg shadow-black/5 dark:shadow-black/20
          hover:border-primary-500/40 hover:shadow-primary-500/10
          transition-all duration-300
        ">
          {/* ── Image ─────────────────────────────────────────────────────── */}
          <div className="relative h-52 overflow-hidden bg-gray-100 dark:bg-dark-600">
            {resolvedImg && !imgFailed ? (
              <Image
                src={resolvedImg.src}
                alt={auction.title || 'Auction item'}
                fill
                priority={index < 3}
                unoptimized={resolvedImg.unoptimized}
                onError={() => setImgFailed(true)}
                className="object-cover transition-transform duration-300 group-hover:scale-105"
                sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
              />
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-primary-500/15 to-accent-500/10 text-primary-500/60 dark:text-white/30">
                <Gavel size={36} className="mb-2" />
                <span className="text-[11px] font-medium uppercase tracking-wider">No Image</span>
              </div>
            )}
            {/* Gradient overlay */}
            <div className="absolute inset-0 bg-gradient-to-t from-dark-800/80 via-transparent to-transparent pointer-events-none" />

            {/* Hot badge */}
            {isHot && !isExpired && (
              <div className="absolute top-3 left-3 flex items-center gap-1 bg-accent-500/90 text-black text-[10px] font-bold px-2 py-0.5 rounded-full">
                <TrendingUp size={10} /> HOT
              </div>
            )}

            {/* Expired overlay */}
            {isExpired && (
              <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                <span className="text-white font-bold text-sm tracking-widest uppercase">Ended</span>
              </div>
            )}

            {/* Timer top-right */}
            {!isExpired && (
              <div className="absolute top-3 right-3 bg-black/75 rounded-lg px-2 py-1">
                <Timer endTime={auction.endTime} compact onExpire={() => setIsExpired(true)} />
              </div>
            )}
          </div>

          {/* ── Body ──────────────────────────────────────────────────────── */}
          <div className="p-4">
            {/* Category */}
            <div className="flex items-center gap-2 mb-2">
              <span className={`inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full ${catColor}`}>
                <Tag size={9} />
                {auction.category}
              </span>
              {auction.condition && (
                <span className="text-xs text-gray-500 dark:text-white/30">
                  {auction.condition}
                </span>
              )}
            </div>

            {/* Title */}
            <h3 className="font-semibold text-sm leading-snug line-clamp-2 text-gray-900 dark:text-white mb-3 group-hover:text-primary-600 dark:group-hover:text-primary-300 transition-colors">
              {auction.title}
            </h3>

            {/* Price row */}
            <div className="flex items-end justify-between">
              <div>
                <p className="text-[10px] text-gray-500 dark:text-white/40 uppercase tracking-wider mb-0.5">
                  {bidCount > 0 ? 'Current Bid' : 'Starting Bid'}
                </p>
                <p className="text-lg font-bold text-amber-600 dark:text-accent-400 font-outfit">
                  ₹{currentBid.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-gray-500 dark:text-white/40 uppercase tracking-wider mb-0.5">
                  {bidCount} bid{bidCount !== 1 ? 's' : ''}
                </p>
                {currentBid > startingPrice && (
                  <p className="text-xs text-gray-400 dark:text-white/30 line-through">
                    ₹{startingPrice.toLocaleString('en-IN')}
                  </p>
                )}
              </div>
            </div>

            {/* CTA */}
            <div className={`
              mt-4 w-full py-2 rounded-lg text-center text-xs font-semibold tracking-wide
              transition-all duration-200
              ${isExpired
                ? 'bg-gray-100 dark:bg-white/5 text-gray-400 dark:text-white/30'
                : 'bg-primary-600/90 dark:bg-primary-600/80 text-white group-hover:bg-primary-500 group-hover:shadow-lg group-hover:shadow-primary-500/30'}
            `}>
              {isExpired ? 'Auction Ended' : 'Place Bid →'}
            </div>
          </div>
        </div>
      </Link>
    </motion.div>
  )
}

// ── Skeleton ──────────────────────────────────────────────────────────────────
export function AuctionCardSkeleton() {
  return (
    <div className="rounded-2xl overflow-hidden border border-gray-200 dark:border-white/5 bg-white dark:bg-dark-700 animate-pulse">
      <div className="h-52 bg-gray-200 dark:bg-dark-600" />
      <div className="p-4 space-y-3">
        <div className="h-3 w-20 bg-gray-200 dark:bg-dark-500 rounded" />
        <div className="h-4 w-3/4 bg-gray-200 dark:bg-dark-500 rounded" />
        <div className="h-4 w-1/2 bg-gray-200 dark:bg-dark-500 rounded" />
        <div className="h-8 bg-gray-200 dark:bg-dark-500 rounded-lg mt-4" />
      </div>
    </div>
  )
}
