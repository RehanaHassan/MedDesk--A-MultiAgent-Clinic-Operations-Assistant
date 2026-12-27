import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { CalendarPlus, Phone } from 'lucide-react'

import { FormError } from '@/components/AuthLayout'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Loading, LongPanel, Notice, PageHeader, Panel, PersonRow } from '@/components/page'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { api, errorMessage } from '@/lib/api'
import {
  canChange,
  formatLongDate,
  formatShortDay,
  formatTime,
  isBefore,
  unclosedPath,
  type Appointment,
  type Clinic,
  type Doctor,
} from '@/lib/clinic'
import { formatPhone } from '@/lib/patients'
import { receptionPaths } from '@/pages/reception/paths'

type Action = { kind: 'cancel' | 'no-show'; appointment: Appointment }

/** Story 37: every Doctor's Appointments today, with Book, Reschedule, Cancel and No-show.
 * Below them, those of earlier days that are still Booked, to mark as No-show (story 38). */
export function TodayPage() {
  const [clinic, setClinic] = useState<Clinic | null>(null)
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [appointments, setAppointments] = useState<Appointment[] | null>(null)
  const [unclosed, setUnclosed] = useState<Appointment[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [doctorId, setDoctorId] = useState('all')
  const [version, setVersion] = useState(0)

  const [action, setAction] = useState<Action | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    let current = true
    api.get<Clinic>('/clinic').then(
      (c) =>
        Promise.all([
          api.get<Doctor[]>('/doctors'),
          api.get<Appointment[]>(`/appointments?date_from=${c.today}&date_to=${c.today}`),
          api.get<Appointment[]>(unclosedPath(c.today)),
        ]).then(
          ([ds, list, old]) => {
            if (!current) return
            setClinic(c)
            setDoctors(ds)
            setAppointments(list)
            setUnclosed(old.reverse())
            setLoadError(null)
          },
        ),
      () => current && setLoadError("Could not load today's appointments. Refresh the page to try again."),
    ).catch(() => current && setLoadError("Could not load today's appointments. Refresh the page to try again."))
    return () => {
      current = false
    }
  }, [version])

  // Keep the Clinic's clock (and so the No-show buttons) current while the desk is open.
  useEffect(() => {
    const timer = setInterval(() => setVersion((v) => v + 1), 60_000)
    return () => clearInterval(timer)
  }, [])

  const closeDialog = useCallback(() => setAction(null), [])

  const run = async () => {
    if (!action) return
    const { kind, appointment } = action
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await api.post<Appointment>(`/appointments/${appointment.id}/${kind}`)
      setNotice(
        kind === 'cancel'
          ? `Cancelled ${appointment.patient_name}'s ${formatTime(appointment.slot_start)} appointment with ${appointment.doctor_name}.`
          : `Marked ${appointment.patient_name} as a No-show for ${formatShortDay(appointment.slot_start)} at ${formatTime(appointment.slot_start)}.`,
      )
      setVersion((v) => v + 1)
    } catch (err) {
      setError(errorMessage(err) ?? 'Something went wrong. Nothing was changed; try again.')
    } finally {
      setBusy(false)
      setAction(null)
    }
  }

  const shown = (appointments ?? []).filter((a) => doctorId === 'all' || String(a.doctor_id) === doctorId)
  const shownUnclosed = unclosed.filter((a) => doctorId === 'all' || String(a.doctor_id) === doctorId)
  const count = (status: Appointment['status']) => shown.filter((a) => a.status === status).length
  const stats: [string, number][] = [
    ['All appointments', shown.length],
    ['Still booked', count('Booked')],
    ['Completed', count('Completed')],
    ['No-show', count('No-show')],
  ]
  if (count('Cancelled')) stats.push(['Cancelled', count('Cancelled')])

  return (
    <section className="space-y-6">
      <PageHeader
        title="Today's appointments"
        subtitle={clinic ? formatLongDate(clinic.today) : '\u00a0'}
        action={
          <Button asChild>
            <Link to={receptionPaths.calendar}>
              <CalendarPlus /> Book an appointment
            </Link>
          </Button>
        }
      />

      <FormError message={loadError} />
      <Notice>{notice}</Notice>
      <FormError message={error} />

      {!appointments && !loadError && <Loading />}

      {clinic && appointments && (
        <>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-flow-col sm:auto-cols-fr sm:grid-cols-none">
            {stats.map(([label, count]) => (
              <div key={label} className="bg-card px-5 py-3.5">
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="text-3xl font-bold tabular-nums">{count}</dd>
              </div>
            ))}
          </dl>

          <Panel
            title={doctors.find((d) => String(d.id) === doctorId)?.name ?? 'All doctors'}
            aside={
              <Select aria-label="Show appointments for" className="text-foreground" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
                <option value="all">All doctors</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            }
          >
            {shown.length === 0 ? (
              <p className="p-6 text-center text-muted-foreground">No appointments today.</p>
            ) : (
              <ul className="divide-y">
                {shown.map((a) => {
                  const changeable = canChange(a, clinic.now)
                  const slotPassed = !isBefore(clinic.now, a.slot_end)
                  return (
                    <PersonRow
                      key={a.id}
                      lead={formatTime(a.slot_start)}
                      name={a.patient_name}
                      detail={
                        <span className="flex flex-wrap gap-x-3">
                          {a.doctor_name}
                          {a.patient_phone && (
                            <a className="inline-flex items-center gap-1 whitespace-nowrap hover:text-foreground" href={`tel:${a.patient_phone}`}>
                              <Phone className="size-3" /> {formatPhone(a.patient_phone)}
                            </a>
                          )}
                        </span>
                      }
                    >
                      <StatusBadge status={a.status} cancelledBy={a.cancelled_by} />
                      {a.status === 'Booked' && (
                        <div className="flex flex-wrap gap-2 max-sm:w-full">
                          {changeable && (
                            <>
                              <Button variant="outline" asChild>
                                <Link to={`${receptionPaths.calendar}?reschedule=${a.id}`}>Reschedule</Link>
                              </Button>
                              <Button variant="outline" onClick={() => (setNotice(null), setAction({ kind: 'cancel', appointment: a }))}>
                                Cancel
                              </Button>
                            </>
                          )}
                          {/* Offered once the visit has started; it works when the Slot has passed. */}
                          {!changeable && (
                            <Button
                              variant="outline"
                              disabled={!slotPassed}
                              title={slotPassed ? undefined : `Available after ${formatTime(a.slot_end)}, once the Slot has passed`}
                              onClick={() => (setNotice(null), setAction({ kind: 'no-show', appointment: a }))}
                            >
                              Mark No-show
                            </Button>
                          )}
                        </div>
                      )}
                    </PersonRow>
                  )
                })}
              </ul>
            )}
          </Panel>

          <LongPanel
            title="Earlier days, still booked"
            note="Mark a No-show if the patient did not come. If they did, the doctor writes the visit note."
            items={shownUnclosed}
          >
            {(a) => (
              <PersonRow
                key={a.id}
                name={a.patient_name}
                detail={`${formatShortDay(a.slot_start)}, ${formatTime(a.slot_start)} · ${a.doctor_name}`}
              >
                <Button variant="outline" onClick={() => (setNotice(null), setAction({ kind: 'no-show', appointment: a }))}>
                  Mark No-show
                </Button>
              </PersonRow>
            )}
          </LongPanel>
        </>
      )}

      <ConfirmDialog
        open={action !== null}
        title={action?.kind === 'cancel' ? 'Cancel this appointment?' : 'Mark as No-show?'}
        confirmLabel={action?.kind === 'cancel' ? 'Cancel appointment' : 'Mark No-show'}
        cancelLabel={action?.kind === 'cancel' ? 'Keep it' : 'Go back'}
        destructive={action?.kind === 'cancel'}
        busy={busy}
        onConfirm={() => void run()}
        onCancel={closeDialog}
      >
        {action && (
          <>
            <p>
              <span className="font-medium">{action.appointment.patient_name}</span> with {action.appointment.doctor_name}
            </p>
            <p>
              {formatLongDate(action.appointment.slot_start)} at {formatTime(action.appointment.slot_start)}
            </p>
            <p className="text-muted-foreground">
              {action.kind === 'cancel'
                ? 'It shows as Cancelled by the Clinic, the Slot is freed, and the Patient is emailed if they gave an email.'
                : 'This records that the Patient did not come. It cannot be undone.'}
            </p>
          </>
        )}
      </ConfirmDialog>
    </section>
  )
}
