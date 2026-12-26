import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowLeft } from 'lucide-react'

import { roleHome } from '@/auth/roles'
import { FormError } from '@/components/AuthLayout'
import { Empty, Loading, PageHeader } from '@/components/page'
import { PatientLine } from '@/components/PatientPicker'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { api, errorCode } from '@/lib/api'
import { formatLongDate, formatTime } from '@/lib/clinic'
import { soapSections, type PatientHistory, type VisitNote } from '@/lib/visitNotes'

/** Story 46: every Appointment of one Patient, with the full Visit Notes (Doctors only). */
export function PatientHistoryPage() {
  const patientId = Number(useParams().patientId)
  const [history, setHistory] = useState<PatientHistory | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let current = true
    api.get<PatientHistory>(`/patients/${patientId}/history`).then(
      (h) => current && setHistory(h),
      (err) =>
        current &&
        setError(errorCode(err) === 'patient_not_found' ? 'No such Patient.' : 'Could not load the history. Try again.'),
    )
    return () => {
      current = false
    }
  }, [patientId])

  const notes = history?.entries.filter((e) => e.visit_note).length ?? 0

  return (
    <section className="space-y-6">
      <PageHeader
        title={history?.patient.name ?? 'Patient history'}
        subtitle={
          history && (
            <>
              <PatientLine patient={history.patient} className="text-base [&>span:first-child]:hidden" />
              {history.entries.length} appointment{history.entries.length === 1 ? '' : 's'}, {notes} visit note{notes === 1 ? '' : 's'}
            </>
          )
        }
        action={
          <Button variant="outline" asChild>
            <Link to={roleHome.Doctor}>
              <ArrowLeft /> Back to my day
            </Link>
          </Button>
        }
      />

      <FormError message={error} />
      {!history && !error && <Loading />}

      {history && (
        <>
          {history.entries.length === 0 ? (
            <Empty>No appointments yet.</Empty>
          ) : (
            <ol className="space-y-3">
              {history.entries.map(({ appointment: a, visit_note: note }) => (
                <li key={a.id} className="space-y-3 rounded-xl border bg-card p-4 sm:px-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">
                      {formatLongDate(a.slot_start)} · {formatTime(a.slot_start)}
                    </span>
                    <StatusBadge status={a.status} cancelledBy={a.cancelled_by} />
                    <span className="text-sm text-muted-foreground">
                      {a.doctor_name} · {a.specialty}
                    </span>
                  </div>
                  {note && <NoteSections note={note} />}
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </section>
  )
}

function NoteSections({ note }: { note: VisitNote }) {
  return (
    <dl className="grid gap-3 text-sm sm:grid-cols-[8rem_1fr]">
      {soapSections.map(({ key, label }) => (
        <div key={key} className="contents">
          <dt className="font-medium text-muted-foreground">{label}</dt>
          <dd className="whitespace-pre-wrap">{note[key] || '—'}</dd>
        </div>
      ))}
      <dt className="sr-only">Approved</dt>
      <dd className="text-xs text-muted-foreground sm:col-start-2">
        Approved by {note.approved_by_name}, {new Date(note.approved_at).toLocaleString('en-GB')}
      </dd>
    </dl>
  )
}
