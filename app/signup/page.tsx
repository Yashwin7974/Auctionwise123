'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { Mail, Lock, User, Gavel, Eye, EyeOff, Loader2, CheckCircle } from 'lucide-react'
import { signUp } from '@/lib/auth'
import { useAuth } from '@/components/AuthProvider'
import toast from 'react-hot-toast'

const RULES = [
  { label: '8+ characters',   test: (p: string) => p.length >= 8 },
  { label: 'Uppercase letter', test: (p: string) => /[A-Z]/.test(p) },
  { label: 'Number or symbol', test: (p: string) => /[0-9!@#$%^&*]/.test(p) },
]

function getSignupErrorMessage(err: unknown): string {
  const code = (err as { code?: string })?.code ?? ''
  const msg = err instanceof Error ? err.message : ''
  const combined = `${code} ${msg}`

  if (combined.includes('email-already-in-use')) return 'Email already in use — try logging in'
  if (combined.includes('weak-password')) return 'Password is too weak'
  if (combined.includes('invalid-email')) return 'Please enter a valid email address'
  if (combined.includes('too-many-requests')) return 'Too many attempts — please try again later'
  if (combined.includes('network-request-failed')) return 'Network error — check your connection'
  return 'Sign up failed — please try again'
}

export default function SignupPage() {
  const router = useRouter()
  const { user, loading: authLoading } = useAuth()
  const [name,     setName]     = useState('')
  const [email,    setEmail]    = useState('')
  const [password, setPassword] = useState('')
  const [showPw,   setShowPw]   = useState(false)
  const [loading,  setLoading]  = useState(false)
  const [error,    setError]    = useState('')

  useEffect(() => {
    if (!authLoading && user) {
      router.replace('/dashboard')
    }
  }, [user, authLoading, router])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    const trimmedName = name.trim()
    const trimmedEmail = email.trim()

    if (trimmedName.length < 2) {
      const msg = 'Please enter your full name'
      setError(msg)
      toast.error(msg)
      return
    }
    if (password.length < 8) {
      const msg = 'Password must be at least 8 characters'
      setError(msg)
      toast.error(msg)
      return
    }

    setLoading(true)
    try {
      await signUp(trimmedEmail, password, trimmedName)
      toast.success('Account created! Welcome to AuctionWise 🎉')
      router.push('/dashboard')
    } catch (err: unknown) {
      const friendly = getSignupErrorMessage(err)
      setError(friendly)
      toast.error(friendly)
    } finally {
      setLoading(false)
    }
  }

  if (!authLoading && user) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-dark-900 flex items-center justify-center">
        <Loader2 size={32} className="animate-spin text-primary-400" />
      </div>
    )
  }

  const inputCls = "w-full pl-10 pr-4 py-3 rounded-xl bg-slate-100 dark:bg-dark-600/80 border border-slate-200 dark:border-white/5 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-white/20 text-sm focus:outline-none focus:border-primary-500/50 focus:ring-1 focus:ring-primary-500/20 transition-all"

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-dark-900 flex items-center justify-center px-4 pt-24 pb-12 relative overflow-hidden">
      {/* Background orbs (zero-filter radial gradients) */}
      <div
        className="absolute top-1/4 right-1/4 w-96 h-96 rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(124,58,237,0.12) 0%, transparent 70%)' }}
      />
      <div
        className="absolute bottom-1/4 left-1/4 w-80 h-80 rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(245,158,11,0.08) 0%, transparent 70%)' }}
      />

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="relative w-full max-w-md"
      >
        <div className="bg-white/95 dark:bg-dark-700/90 backdrop-blur-sm border border-slate-200 dark:border-white/10 rounded-3xl p-8 shadow-2xl shadow-black/10 dark:shadow-black/40">
          {/* Logo */}
          <div className="text-center mb-8">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center shadow-xl shadow-primary-500/30 mx-auto mb-4">
              <Gavel size={26} className="text-white" />
            </div>
            <h1 className="text-2xl font-bold font-outfit text-slate-900 dark:text-white">Create account</h1>
            <p className="text-sm text-slate-500 dark:text-white/40 mt-1">Join AuctionWise and start bidding</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div role="alert" className="px-4 py-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 dark:text-red-400 text-xs font-medium">
                {error}
              </div>
            )}

            {/* Name */}
            <div className="relative">
              <User size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-white/30" />
              <input
                type="text"
                required
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Your full name"
                className={inputCls}
                autoComplete="name"
                aria-label="Full name"
              />
            </div>

            {/* Email */}
            <div className="relative">
              <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-white/30" />
              <input
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={inputCls}
                autoComplete="email"
                aria-label="Email address"
              />
            </div>

            {/* Password */}
            <div className="relative">
              <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-white/30" />
              <input
                type={showPw ? 'text' : 'password'}
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Create a strong password"
                className={inputCls + ' pr-10'}
                autoComplete="new-password"
                aria-label="Password"
              />
              <button
                type="button"
                onClick={() => setShowPw(v => !v)}
                aria-label={showPw ? 'Hide password' : 'Show password'}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-white/30 hover:text-slate-600 dark:hover:text-white/60 transition-colors"
              >
                {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            {/* Password strength indicators */}
            {password && (
              <div className="flex gap-3 flex-wrap">
                {RULES.map(r => (
                  <div key={r.label} className={`flex items-center gap-1 text-[11px] transition-colors ${r.test(password) ? 'text-green-600 dark:text-green-400' : 'text-slate-400 dark:text-white/20'}`}>
                    <CheckCircle size={11} />
                    {r.label}
                  </div>
                ))}
              </div>
            )}

            <motion.button
              type="submit"
              disabled={loading}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-primary-600 to-primary-500 hover:from-primary-500 hover:to-primary-400 text-white font-semibold text-sm shadow-lg shadow-primary-500/20 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2"
            >
              {loading ? <><Loader2 size={16} className="animate-spin" /> Creating Account...</> : 'Create Account'}
            </motion.button>
          </form>

          <p className="text-center text-sm text-slate-500 dark:text-white/40 mt-6">
            Already have an account?{' '}
            <Link href="/login" className="text-primary-600 dark:text-primary-400 hover:text-primary-500 dark:hover:text-primary-300 font-semibold transition-colors">
              Log In
            </Link>
          </p>
        </div>
      </motion.div>
    </div>
  )
}
