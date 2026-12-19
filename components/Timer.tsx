'use client'

import { useEffect, useRef, useState } from 'react'
import { Timestamp } from 'firebase/firestore'

export type TimestampLike =
  | Timestamp
  | Date
  | number
  | string
  | { seconds: number; nanoseconds?: number }
  | { _seconds: number; _nanoseconds?: number }
  | null
  | undefined

export function toMillis(value: TimestampLike): number {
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
    if ('toMillis' in value && typeof value.toMillis === 'function') {
      const ms = value.toMillis()
      return Number.isFinite(ms) ? ms : 0
    }
    if ('seconds' in value && typeof value.seconds === 'number') {
      const ns = typeof value.nanoseconds === 'number' ? value.nanoseconds : 0
      return value.seconds * 1000 + Math.floor(ns / 1_000_000)
    }
    if ('_seconds' in value && typeof value._seconds === 'number') {
      const ns = typeof value._nanoseconds === 'number' ? value._nanoseconds : 0
      return value._seconds * 1000 + Math.floor(ns / 1_000_000)
    }
  }
  return 0
}

interface TimeLeft {
  days:    number
  hours:   number
  minutes: number
  seconds: number
  total:   number
}

function calcTimeLeft(endMs: number): TimeLeft {
  const total   = endMs - Date.now()
  if (total <= 0) return { days: 0, hours: 0, minutes: 0, seconds: 0, total: 0 }
  const days    = Math.floor(total / 86_400_000)
  const hours   = Math.floor((total % 86_400_000) / 3_600_000)
  const minutes = Math.floor((total % 3_600_000)  / 60_000)
  const seconds = Math.floor((total % 60_000)      / 1_000)
  return { days, hours, minutes, seconds, total }
}

interface TimerProps {
  endTime:   TimestampLike
  compact?:  boolean   // compact = single line, e.g. for cards
  onExpire?: () => void
}

export default function Timer({ endTime, compact = false, onExpire }: TimerProps) {
  const endMs       = toMillis(endTime)
  const [timeLeft, setTimeLeft] = useState<TimeLeft | null>(null)
  const onExpireRef = useRef(onExpire)
  const firedForRef = useRef<number | null>(null)

  useEffect(() => {
    onExpireRef.current = onExpire
  }, [onExpire])

  useEffect(() => {
    const tick = () => {
      const tl = calcTimeLeft(endMs)
      setTimeLeft(tl)
      if (tl.total <= 0) {
        if (firedForRef.current !== endMs) {
          firedForRef.current = endMs
          onExpireRef.current?.()
        }
        return true
      }
      return false
    }

    if (tick()) return

    const id = setInterval(() => {
      if (tick()) {
        clearInterval(id)
      }
    }, 1000)

    return () => clearInterval(id)
  }, [endMs])

  // Render stable placeholder before mount to prevent SSR/client hydration mismatches
  if (timeLeft === null) {
    if (compact) {
      return (
        <span className="font-mono text-xs font-semibold text-accent-400">
          ⏱ --:--:--
        </span>
      )
    }
    return (
      <div className="flex gap-3">
        {['Days', 'Hours', 'Minutes', 'Seconds'].map(label => (
          <div
            key={label}
            className="flex flex-col items-center justify-center w-16 h-16 rounded-xl border border-primary-500/30 bg-primary-500/10 text-primary-600 dark:text-primary-300"
          >
            <span className="text-xl font-bold font-mono leading-none">--</span>
            <span className="text-[9px] uppercase tracking-widest opacity-70 mt-0.5">{label}</span>
          </div>
        ))}
      </div>
    )
  }

  const isExpired = timeLeft.total <= 0
  const isUrgent  = timeLeft.total > 0 && timeLeft.total < 60_000

  if (isExpired) {
    return (
      <span className={`font-bold uppercase tracking-wider ${compact ? 'text-xs' : 'text-sm'} text-red-500`}>
        ⏱ Ended
      </span>
    )
  }

  // ── Compact (card) view ────────────────────────────────────────────────────
  if (compact) {
    const label = timeLeft.days > 0
      ? `${timeLeft.days}d ${String(timeLeft.hours).padStart(2, '0')}h ${String(timeLeft.minutes).padStart(2, '0')}m`
      : `${String(timeLeft.hours).padStart(2, '0')}:${String(timeLeft.minutes).padStart(2, '0')}:${String(timeLeft.seconds).padStart(2, '0')}`
    return (
      <span className={`font-mono text-xs font-semibold ${isUrgent ? 'text-red-400 animate-pulse' : 'text-accent-400'}`}>
        ⏱ {label}
      </span>
    )
  }

  // ── Full (detail page) view ────────────────────────────────────────────────
  const blocks = [
    { label: 'Days',    value: timeLeft.days },
    { label: 'Hours',   value: timeLeft.hours },
    { label: 'Minutes', value: timeLeft.minutes },
    { label: 'Seconds', value: timeLeft.seconds },
  ]

  return (
    <div className="flex gap-3">
      {blocks.map(({ label, value }) => (
        <div
          key={label}
          className={`
            flex flex-col items-center justify-center
            w-16 h-16 rounded-xl border
            ${isUrgent
              ? 'border-red-500/50 bg-red-500/10 text-red-500 dark:text-red-400'
              : 'border-primary-500/30 bg-primary-500/10 text-primary-600 dark:text-primary-300'}
          `}
        >
          <span className="text-xl font-bold font-mono leading-none">
            {String(value).padStart(2, '0')}
          </span>
          <span className="text-[9px] uppercase tracking-widest opacity-70 mt-0.5">
            {label}
          </span>
        </div>
      ))}
    </div>
  )
}
