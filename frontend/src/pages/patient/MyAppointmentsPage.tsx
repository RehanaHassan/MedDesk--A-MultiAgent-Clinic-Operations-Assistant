import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { CalendarPlus } from 'lucide-react'

import { useAuth } from '@/auth/AuthProvider'
import { roleHome } from '@/auth/roles'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Avatar, Empty, Loading, Notice, PageHeader } from '@/components/page'
import { StatusBadge } from '@/components/StatusBadge'
import { FormError } from '@/components/AuthLayout'
import { Button } from '@/components/ui/button'
import { api, errorMessage } from '@/lib/api'
import { canChange, formatDay, formatLongDate, formatShortDay, formatTime, isBefore, type Appointment, type Clinic } from '@/lib/clinic'
import { cn } from '@/lib/utils'

export const bookPath = `${roleHome.Patient}/book`

type Loaded = { clinic: Clinic; appointments: Appointment[] }

/** Story 17: upcoming and past Appointments, with Reschedule and Cancel (story 18). */
export function MyAppointmentsPage() {
  const { state } = useAuth()
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState<Appointment | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const [clinic, appointments] = await Promise.all([
        api.get<Clinic>('/clinic'),
        api.get<Appointment[]>('/appointments'),
      ])
      setLoaded({ clinic, appointments })
      setLoadError(null)
    } catch {
      setLoadError('Could not load your appointments. Refresh the page to try again.')
    }
  }, [])

  useEffect(() => {
    let current = true
    Promise.all([api.get<Clinic>('/clinic'), api.get<Appointment[]>('/appointments')]).then(
      ([clinic, appointments]) => current && setLoaded({ clinic, appointments }),
      () => current && setLoadError('Could not load your appointments. Refresh the page to try again.'),
    )
    return () => {
      current = false
    }
  }, [])

  const confirmCancel = async () => {
    if (!cancelling) return
    setBusy(true)
    setActionError(null)
    try {
      await api.post<Appointment>(`/appointments/${cancelling.id}/cancel`)
      setNotice(`Your appointment with ${cancelling.doctor_name} on ${formatLongDate(cancelling.slot_start)} is cancelled.`)
    } catch (error) {
      setActionError(errorMessage(error) ?? 'Could not cancel the appointment. Try again.')
    } finally {
      setCancelling(null)
      setBusy(false)
      void load()
    }
  }

  const now = loaded?.clinic.now ?? ''
  const upcoming = loaded?.appointments.filter((a) => isBefore(now, a.slot_start)) ?? []
  const past = (loaded?.appointments.filter((a) => !isBefore(now, a.slot_start)) ?? []).reverse()

  const next = upcoming.find((a) => canChange(a, now))
  const others = upcoming.filter((a) => a !== next && a.status === 'Booked')
  const cancelled = upcoming.filter((a) => a.status === 'Cancelled')
  const firstName = state.status === 'signedIn' ? state.me.name.split(/\s+/)[0] : ''

  return (
    <section className="max-w-3xl space-y-6">
      <PageHeader
        title={firstName ? `Hello, ${firstName}` : 'My appointments'}
        action={
          // On smaller screens Book is in the bottom bar; with nothing booked it is in the card.
          next && (
            <Button className="max-lg:hidden" asChild>
              <Link to={bookPath}>
                <CalendarPlus /> Book a visit
              </Link>
            </Button>
          )
        }
      />

      <Notice>{notice}</Notice>
      <FormError message={actionError ?? loadError} />
      {!loaded && !loadError && <Loading />}

      {loaded && (
        <>
          {next ? (
            <section className="space-y-4 rounded-2xl bg-deep p-5 text-deep-foreground sm:p-6">
              <div>
                <h2 className="text-sm text-deep-muted">Your next appointment</h2>
                <p className="mt-1 text-2xl leading-tight font-bold">
                  {formatDay(next.slot_start)} at {formatTime(next.slot_start)}
                </p>
                <p className="mt-1.5">
                  {next.doctor_name}, {next.specialty}
                </p>
              </div>
              <ChangeButtons appointment={next} onCancel={setCancelling} onDeep />
            </section>
          ) : (
            <section className="space-y-4 rounded-2xl bg-accent p-5 text-accent-foreground sm:p-6">
              <p className="text-lg font-semibold">You have no upcoming appointments.</p>
              <Button asChild>
                <Link to={bookPath}>Book a visit</Link>
              </Button>
            </section>
          )}

          {others.length > 0 && (
            <VisitList title="Also coming up">
              {others.map((a) => (
                <Visit key={a.id} appointment={a}>
                  {canChange(a, now) && <ChangeButtons appointment={a} onCancel={setCancelling} />}
                </Visit>
              ))}
            </VisitList>
          )}

          {cancelled.length > 0 && (
            <VisitList title="Cancelled">
              {cancelled.map((a) => (
                <Visit key={a.id} appointment={a} />
              ))}
            </VisitList>
          )}

          <VisitList title="Past visits">
            {past.length === 0 ? <Empty>No past visits yet.</Empty> : past.map((a) => <Visit key={a.id} appointment={a} />)}
          </VisitList>
        </>
      )}

      <ConfirmDialog
        open={cancelling !== null}
        title="Cancel this appointment?"
        confirmLabel="Cancel appointment"
        cancelLabel="Keep it"
        destructive
        busy={busy}
        onConfirm={() => void confirmCancel()}
        onCancel={() => setCancelling(null)}
      >
        {cancelling && (
          <>
            <p>
              <span className="font-medium">{cancelling.doctor_name}</span> ({cancelling.specialty})
            </p>
            <p>
              {formatLongDate(cancelling.slot_start)} at {formatTime(cancelling.slot_start)}
            </p>
            <p className="text-muted-foreground">The Slot is freed for someone else.</p>
          </>
        )}
      </ConfirmDialog>
    </section>
  )
}

function VisitList({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}

function Visit({ appointment, children }: { appointment: Appointment; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
      <Avatar name={appointment.doctor_name} />
      <div className="min-w-0 flex-1 basis-40">
        <p className="font-semibold">{appointment.doctor_name}</p>
        <p className="text-sm text-muted-foreground">
          {formatShortDay(appointment.slot_start)} {appointment.slot_start.slice(0, 4)}, {formatTime(appointment.slot_start)}
        </p>
      </div>
      <StatusBadge status={appointment.status} cancelledBy={appointment.cancelled_by} />
      {children}
    </div>
  )
}

function ChangeButtons({
  appointment,
  onCancel,
  onDeep,
}: {
  appointment: Appointment
  onCancel: (appointment: Appointment) => void
  onDeep?: boolean
}) {
  return (
    <div className="flex w-full gap-2.5 sm:w-auto">
      <Button asChild variant="outline" className={cn('flex-1 sm:flex-none', onDeep && 'border-transparent text-foreground')}>
        <Link to={`${bookPath}?reschedule=${appointment.id}`}>Reschedule</Link>
      </Button>
      <Button
        variant="outline"
        className={cn('flex-1 sm:flex-none', onDeep && 'border-[#8fc3b3] bg-transparent hover:bg-white/10 hover:text-deep-foreground')}
        onClick={() => onCancel(appointment)}
      >
        Cancel
      </Button>
    </div>
  )
}
