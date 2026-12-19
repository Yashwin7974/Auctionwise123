import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  updateProfile,
  type User,
} from 'firebase/auth'
import { auth } from './firebase'

// ── Sign Up ──────────────────────────────────────────────────────────────────
export async function signUp(email: string, password: string, displayName: string) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password)
  const trimmedName = displayName.trim()
  if (trimmedName) {
    await updateProfile(cred.user, { displayName: trimmedName })
    await cred.user.reload()
  }
  return cred.user
}

// ── Sign In ──────────────────────────────────────────────────────────────────
export async function signIn(email: string, password: string) {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password)
  return cred.user
}

// ── Sign Out ─────────────────────────────────────────────────────────────────
export async function signOut() {
  await firebaseSignOut(auth)
}

// ── Auth State Observer ──────────────────────────────────────────────────────
export function onAuthChange(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, callback)
}

// ── Get Current User ID Token (for server-side verification) ─────────────────
export async function getIdToken(): Promise<string | null> {
  const user = auth.currentUser
  if (!user) return null
  return user.getIdToken()
}
