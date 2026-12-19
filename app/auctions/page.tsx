import { getInitialAuctionsAdmin } from '@/lib/firebase-admin'
import AuctionsClient from './AuctionsClient'

export const revalidate = 30

export default async function AuctionsPage() {
  let initialAuctions: Awaited<ReturnType<typeof getInitialAuctionsAdmin>> = []
  try {
    initialAuctions = await getInitialAuctionsAdmin()
  } catch {
    initialAuctions = []
  }

  return <AuctionsClient initialAuctions={initialAuctions} />
}
