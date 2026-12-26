import { useEffect, useState } from 'react'

import { FormError } from '@/components/AuthLayout'
import { Avatar, Empty, Loading, PageHeader } from '@/components/page'
import { api } from '@/lib/api'
import { formatLongDate } from '@/lib/clinic'
import type { VisitPlan } from '@/lib/visitNotes'

/** Story 31: the date, Doctor and Plan of each past visit, newest first. */
export function VisitPlansPage() {
  const [plans, setPlans] = useState<VisitPlan[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let current = true
    api.get<VisitPlan[]>('/visit-notes/plans').then(
      (list) => current && setPlans(list),
      () => current && setError('Could not load your visit plans. Refresh the page to try again.'),
    )
    return () => {
      current = false
    }
  }, [])

  return (
    <section className="max-w-3xl space-y-6">
      <PageHeader title="My visit plans" subtitle="What your doctor asked you to do after each visit." />

      <FormError message={error} />
      {!plans && !error && <Loading />}

      {plans?.length === 0 && <Empty>No visit plans yet. They appear here after your doctor completes a visit.</Empty>}
      {plans && plans.length > 0 && (
        <ul className="space-y-3">
          {plans.map((p) => (
            <li key={p.appointment_id} className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <Avatar name={p.doctor_name} />
                <div>
                  <h2 className="font-semibold">{p.doctor_name}</h2>
                  <p className="text-sm text-muted-foreground">{formatLongDate(p.slot_start)}</p>
                </div>
              </div>
              <Plan text={p.plan} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** The Plan exactly as the Doctor wrote it; several lines read better as points. */
function Plan({ text }: { text: string }) {
  const lines = text.split('\n').filter((line) => line.trim())
  if (lines.length < 2) return <p>{text}</p>
  return (
    <ul className="list-disc space-y-1 pl-5">
      {lines.map((line, index) => (
        <li key={index}>{line.replace(/^\s*[-•*]\s+/, '')}</li>
      ))}
    </ul>
  )
}
