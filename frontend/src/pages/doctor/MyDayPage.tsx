import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { History, NotebookPen } from 'lucide-react'

import { useAuth } from '@/auth/AuthProvider'
import { FormError } from '@/components/AuthLayout'
import { Loading, LongPanel, Notice, PageHeader, Panel, PersonRow } from '@/components/page'
import { PatientPicker } from '@/components/PatientPicker'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { formatLongDate, formatShortDay, formatTime, isBefore, unclosedPath, type Appointment, type Clinic } from '@/lib/clinic'
import type { Patient } from '@/lib/patients'
import { doctorPaths } from '@/lib/visitNotes'
import { cn } from '@/lib/utils'

type Loaded = { clinic: Clinic; appointments: Appointment[]; unclosed: Appointment[] }

function greeting(now: string): string {
  const hour = Number(now.slice(11, 13))
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
}

/** "Dr. Sara" for "Dr. Sara Khan". */
const shortName = (name: string) => name.split(/\s+/).slice(0, /^Dr\.?\s/i.test(name) ? 2 : 1).join(' ')

/** "37 years, female" */
function describe(patient: Patient | undefined): string {
  if (!patient) return ''
  return [patient.age !== null && `${patient.age} years`, patient.gender?.toLowerCase()].filter(Boolean).join(', ')
}

/** Story 45: the Doctor's own Appointments today; story 46: open any Patient's history. */
export function MyDayPage() {
  const { state } = useAuth()
  const doctorId = state.status === 'signedIn' ? state.me.doctor_id : null
  const notice = (useLocation().state as { notice?: string } | null)?.notice ?? null
  const navigate = useNavigate()
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [patients, setPatients] = useState<Map<number, Patient>>(new Map())
  const [version, setVersion] = useState(0)

  // Keep "Next patient" right while the page stays open.
  useEffect(() => {
    const timer = setInterval(() => setVersion((v) => v + 1), 60_000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (doctorId === null) return
    let current = true
    api
      .get<Clinic>('/clinic')
      .then((clinic) =>
        Promise.all([
          api.get<Appointment[]>(`/appointments?doctor_id=${doctorId}&date_from=${clinic.today}&date_to=${clinic.today}`),
          api.get<Appointment[]>(`${unclosedPath(clinic.today)}&doctor_id=${doctorId}`),
        ]).then(([appointments, unclosed]) => {
          if (!current) return
          setLoaded({ clinic, appointments, unclosed: unclosed.reverse() })
          setLoadError(null)
        }),
      )
      .catch(() => current && setLoadError("Could not load today's appointments. Refresh the page to try again."))
    return () => {
      current = false
    }
  }, [doctorId, version])

  const shown = (loaded?.appointments ?? []).filter((a) => a.status !== 'Cancelled')

  // Age and gender are on the Patient, not the Appointment. The list is useful without them.
  const ids = [...new Set(shown.map((a) => a.patient_id))].join(',')
  useEffect(() => {
    if (!ids) return
    let current = true
    void Promise.allSettled(ids.split(',').map((id) => api.get<Patient>(`/patients/${id}`))).then((results) => {
      if (current) setPatients(new Map(results.flatMap((r) => (r.status === 'fulfilled' ? [[r.value.id, r.value] as const] : []))))
    })
    return () => {
      current = false
    }
  }, [ids])

  const now = loaded?.clinic.now ?? ''
  const next = shown.find((a) => a.status === 'Booked' && isBefore(now, a.slot_end))
  const later = shown.filter((a) => a !== next && isBefore(now, a.slot_end))
  const earlier = shown.filter((a) => !isBefore(now, a.slot_end))
  const name = state.status === 'signedIn' ? state.me.name : ''

  const list = (title: string, appointments: Appointment[]) =>
    appointments.length > 0 && (
      <Panel title={title}>
        <ul className="divide-y">
          {appointments.map((a) => (
            <PersonRow key={a.id} lead={formatTime(a.slot_start)} name={a.patient_name} detail={describe(patients.get(a.patient_id))}>
              <StatusBadge status={a.status} cancelledBy={a.cancelled_by} />
              <Actions appointment={a} />
            </PersonRow>
          ))}
        </ul>
      </Panel>
    )

  return (
    <section className="space-y-6">
      <PageHeader
        title={loaded ? `${greeting(now)}${name && `, ${shortName(name)}`}` : 'My day'}
        subtitle={loaded ? formatLongDate(loaded.clinic.today) : '\u00a0'}
      />

      <Notice>{notice}</Notice>
      <FormError message={doctorId === null ? 'This account is not linked to a Doctor record.' : loadError} />
      {!loaded && !loadError && doctorId !== null && <Loading />}

      {loaded && (
        <>
          {next ? (
            <section className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-2xl bg-deep px-5 py-5 text-deep-foreground sm:px-6">
              <div className="min-w-0 flex-1 basis-64">
                <h2 className="text-sm text-deep-muted">{isBefore(now, next.slot_start) ? 'Next patient' : 'With you now'}</h2>
                <p className="text-2xl font-bold">
                  {next.patient_name}, {formatTime(next.slot_start)}
                </p>
                <p className="text-deep-muted">{describe(patients.get(next.patient_id))}</p>
              </div>
              <Actions appointment={next} onDeep />
            </section>
          ) : (
            <Message>{shown.length === 0 ? 'No appointments today.' : 'No more patients today.'}</Message>
          )}
          {list('Later today', later)}
          {list('Earlier today', earlier)}
          <LongPanel title="Visit notes still to write" note="From earlier days" items={loaded.unclosed}>
            {(a) => (
              <PersonRow key={a.id} name={a.patient_name} detail={`${formatShortDay(a.slot_start)}, ${formatTime(a.slot_start)}`}>
                <Actions appointment={a} />
              </PersonRow>
            )}
          </LongPanel>
        </>
      )}

      <div className="max-w-xl space-y-3">
        <div>
          <h2 className="font-semibold">Find a patient</h2>
          <p className="text-sm text-muted-foreground">Open any patient's history before a consultation.</p>
        </div>
        <PatientPicker
          selected={null}
          allowWalkIn={false}
          onSelect={(patient) => patient && void navigate(doctorPaths.patientHistory(patient.id))}
        />
      </div>
    </section>
  )
}

function Message({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl bg-accent px-6 py-5 font-semibold text-accent-foreground">{children}</p>
}

function Actions({ appointment, onDeep }: { appointment: Appointment; onDeep?: boolean }) {
  const look = cn(onDeep && 'border-transparent text-foreground')
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" className={look} asChild>
        <Link to={doctorPaths.patientHistory(appointment.patient_id)}>
          <History /> History
        </Link>
      </Button>
      {appointment.status === 'Booked' && (
        <Button variant={onDeep ? 'outline' : 'default'} className={look} asChild>
          <Link to={doctorPaths.visitNote(appointment.id)}>
            <NotebookPen /> Write visit note
          </Link>
        </Button>
      )}
    </div>
  )
}
