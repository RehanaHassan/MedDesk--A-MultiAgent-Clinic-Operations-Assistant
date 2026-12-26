import { useEffect, useState } from 'react'
import { Loader2, RefreshCw } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { api, type Health } from '@/lib/api'

const reachable = () =>
  api.get<Health>('/health').then(
    () => true,
    () => false,
  )

/** Checks the backend's /health endpoint and says so only when it can't be reached:
 * nobody can sign in until it is back. */
export function BackendStatus() {
  const [down, setDown] = useState(false)
  const [checking, setChecking] = useState(false)

  useEffect(() => {
    let active = true
    void reachable().then((ok) => active && setDown(!ok))
    return () => {
      active = false
    }
  }, [])

  const recheck = async () => {
    setChecking(true)
    setDown(!(await reachable()))
    setChecking(false)
  }

  if (!down) return null
  return (
    <div role="alert" className="flex items-center gap-4 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3">
      <p className="flex-1 text-sm text-destructive">MediAssist can't be reached right now, so you can't sign in yet.</p>
      <Button variant="outline" size="sm" disabled={checking} onClick={() => void recheck()}>
        {checking ? <Loader2 className="animate-spin" /> : <RefreshCw />} Check again
      </Button>
    </div>
  )
}
