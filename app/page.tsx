import { getInitialAuctionsAdmin } from '@/lib/firebase-admin'
import HomeClient from './HomeClient'

export const revalidate = 30

export default async function HomePage() {
  let initialAuctions: Awaited<ReturnType<typeof getInitialAuctionsAdmin>> = []
  try {
    initialAuctions = await getInitialAuctionsAdmin()
  } catch {
    initialAuctions = []
  }

  return <HomeClient initialAuctions={initialAuctions} />
}
