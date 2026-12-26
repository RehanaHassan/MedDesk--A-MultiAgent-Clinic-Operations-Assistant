import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'

import { FormError } from '@/components/AuthLayout'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Empty, Loading, Notice, PageHeader } from '@/components/page'
import { PatientLine, PatientPicker } from '@/components/PatientPicker'
import { Button } from '@/components/ui/button'
import { api, errorCode, errorMessage } from '@/lib/api'
import {
  dateOf,
  formatLongDate,
  formatShortDay,
  formatTime,
  nextDays,
  type Appointment,
  type Clinic,
  type Doctor,
  type Slot,
  type Slots,
} from '@/lib/clinic'
import type { Patient } from '@/lib/patients'
import { cn } from '@/lib/utils'
import { receptionPaths } from '@/pages/reception/paths'

type View = 'day' | 'week'

/** What a click on a free Slot does: book for a Patient, move an Appointment, or rebook one the Clinic cancelled. */
type Mode =
  | { kind: 'book'; patient: Patient | null }
  | { kind: 'reschedule'; appointment: Appointment }
  | { kind: 'rebook'; appointment: Appointment; patient: Patient }

type Data = { key: string; appointments: Appointment[]; slots: Map<number, Slot[]> }

/** Refusals that mean "this Slot is no longer free": reload and choose again. */
const STALE_SLOT = new Set(['slot_taken', 'slot_in_past', 'slot_too_far_ahead', 'outside_schedule', 'doctor_on_leave'])

/** Monday of the week holding `day` ("2026-12-17" -> "2026-12-14"). */
function mondayOf(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  const weekday = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7
  return shiftDays(day, -weekday)
}

function shiftDays(day: string, by: number): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + by)).toISOString().slice(0, 10)
}

const timeOf = (iso: string) => iso.slice(11, 16)
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

/**
 * Story 39 (and 40, 43 on screen): free Slots and Appointments, one Doctor's week or
 * every Doctor's day. A click on a free Slot books it for any Patient (found by search
 * or registered as a Walk-in on the spot). ?reschedule=<id> moves that Appointment,
 * ?rebook=<id> books again for a Patient whose Appointment the Clinic cancelled, and
 * ?patient=<id> books for a chosen Patient.
 */
export function CalendarPage() {
  const [params, setParams] = useSearchParams()
  const rescheduleId = params.get('reschedule')
  const rebookId = params.get('rebook')
  const patientId = params.get('patient')

  const [clinic, setClinic] = useState<Clinic | null>(null)
  const [doctors, setDoctors] = useState<Doctor[] | null>(null)
  const [mode, setMode] = useState<Mode>({ kind: 'book', patient: null })
  const [loadError, setLoadError] = useState<string | null>(null)

  const [view, setView] = useState<View>('week')
  const [anchor, setAnchor] = useState<string | null>(null)
  const [doctorFilter, setDoctorFilter] = useState('all')
  const [version, setVersion] = useState(0)
  const [data, setData] = useState<Data | null>(null)

  const [target, setTarget] = useState<{ doctor: Doctor; slot: Slot } | null>(null)
  const [picked, setPicked] = useState<Patient | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // Clinic, Doctors, and whatever the link asks for.
  useEffect(() => {
    let current = true
    const loadMode = async (): Promise<Mode> => {
      if (rescheduleId) return { kind: 'reschedule', appointment: await api.get<Appointment>(`/appointments/${rescheduleId}`) }
      if (rebookId) {
        const appointment = await api.get<Appointment>(`/appointments/${rebookId}`)
        return { kind: 'rebook', appointment, patient: await api.get<Patient>(`/patients/${appointment.patient_id}`) }
      }
      return { kind: 'book', patient: patientId ? await api.get<Patient>(`/patients/${patientId}`) : null }
    }
    Promise.all([api.get<Clinic>('/clinic'), api.get<Doctor[]>('/doctors'), loadMode()]).then(
      ([c, ds, m]) => {
        if (!current) return
        setClinic(c)
        setDoctors(ds)
        setMode(m)
        setAnchor((a) => a ?? c.today)
        if (m.kind !== 'book') setDoctorFilter(String(m.appointment.doctor_id))
      },
      () => current && setLoadError('Could not load the Clinic Calendar. Refresh the page to try again.'),
    )
    return () => {
      current = false
    }
  }, [rescheduleId, rebookId, patientId])

  const locked = mode.kind !== 'book'
  // The week shows one Doctor: the chosen one, or the first. A chosen Doctor who no longer
  // takes appointments gives none, never someone else's Slots.
  const visibleDoctors = useMemo(() => {
    if (doctorFilter !== 'all') return (doctors ?? []).filter((d) => String(d.id) === doctorFilter)
    return view === 'week' ? (doctors ?? []).slice(0, 1) : (doctors ?? [])
  }, [doctors, doctorFilter, view])
  const days = anchor ? (view === 'day' ? [anchor] : nextDays(mondayOf(anchor), 7)) : []
  const from = days[0]
  const to = days[days.length - 1]
  const key = `${from}|${to}|${visibleDoctors.map((d) => d.id).join(',')}|${version}`

  // Appointments and free Slots for the days on screen.
  useEffect(() => {
    if (!from || visibleDoctors.length === 0) return
    let current = true
    const doctorParam = visibleDoctors.length === 1 ? `&doctor_id=${visibleDoctors[0].id}` : ''
    Promise.all([
      api.get<Appointment[]>(`/appointments?date_from=${from}&date_to=${to}${doctorParam}`),
      Promise.all(visibleDoctors.map((d) => api.get<Slots>(`/slots?doctor_id=${d.id}&from=${from}&to=${to}`))),
    ]).then(
      ([appointments, slotLists]) => {
        if (!current) return
        setData({
          key,
          appointments: appointments.filter((a) => a.status !== 'Cancelled'),
          slots: new Map(slotLists.map((s) => [s.doctor_id, s.slots])),
        })
      },
      () => current && setLoadError('Could not load the calendar. Try again.'),
    )
    return () => {
      current = false
    }
  }, [key, from, to, visibleDoctors])

  const ready = data !== null && data.key === key

  const openSlot = (doctor: Doctor, slot: Slot) => {
    setError(null)
    setNotice(null)
    setPicked(mode.kind === 'book' ? mode.patient : null)
    setTarget({ doctor, slot })
  }
  const closeDialog = useCallback(() => {
    setError(null)
    setTarget(null)
  }, [])
  // A refusal was about the Patient picked before; it is stale once the pick changes.
  const pickPatient = (patient: Patient | null) => {
    setError(null)
    setPicked(patient)
  }

  const patientFor = mode.kind === 'rebook' ? mode.patient : picked
  const confirm = async () => {
    if (!target) return
    setBusy(true)
    setError(null)
    try {
      if (mode.kind === 'reschedule') {
        const moved = await api.post<Appointment>(`/appointments/${mode.appointment.id}/reschedule`, {
          new_slot_start: target.slot.start,
        })
        setNotice(`Moved ${moved.patient_name} to ${formatLongDate(moved.slot_start)} at ${formatTime(moved.slot_start)}.`)
        setParams({})
      } else if (patientFor) {
        const booked = await api.post<Appointment>('/appointments', {
          doctor_id: target.doctor.id,
          slot_start: target.slot.start,
          patient_id: patientFor.id,
        })
        setNotice(
          `Booked ${booked.patient_name} with ${booked.doctor_name} on ${formatLongDate(booked.slot_start)} at ${formatTime(booked.slot_start)}.`,
        )
        if (mode.kind === 'rebook') setParams({})
      }
      setTarget(null)
      setVersion((v) => v + 1)
    } catch (err) {
      setError(errorMessage(err) ?? 'Something went wrong. Nothing was changed; try again.')
      if (STALE_SLOT.has(errorCode(err) ?? '')) {
        setTarget(null)
        setVersion((v) => v + 1)
      }
    } finally {
      setBusy(false)
    }
  }

  const move = (direction: -1 | 1) => anchor && setAnchor(shiftDays(anchor, direction * (view === 'day' ? 1 : 7)))

  return (
    <section className="space-y-5">
      <PageHeader
        title="Clinic calendar"
        subtitle={from ? (view === 'day' ? formatLongDate(from) : `${formatShortDay(from)} to ${formatShortDay(to)}`) : '\u00a0'}
        action={
          clinic && (
            <div className="flex flex-wrap gap-2">
              <div className="flex gap-1 rounded-lg border border-input bg-card p-1" role="group" aria-label="View">
                {(['week', 'day'] as const).map((v) => (
                  <Button key={v} size="sm" variant={view === v ? 'default' : 'ghost'} aria-pressed={view === v} onClick={() => setView(v)}>
                    {v === 'day' ? 'Day' : 'Week'}
                  </Button>
                ))}
              </div>
              <Button variant="outline" size="icon" aria-label={view === 'day' ? 'Previous day' : 'Previous week'} onClick={() => move(-1)}>
                <ChevronLeft />
              </Button>
              <Button variant="outline" onClick={() => setAnchor(clinic.today)}>
                Today
              </Button>
              <Button variant="outline" size="icon" aria-label={view === 'day' ? 'Next day' : 'Next week'} onClick={() => move(1)}>
                <ChevronRight />
              </Button>
            </div>
          )
        }
      />

      {mode.kind !== 'book' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-accent px-4 py-2 text-sm">
          <span>
            {mode.kind === 'reschedule' ? 'Moving' : 'Rebooking'}{' '}
            <span className="font-medium">{mode.appointment.patient_name}</span> with {mode.appointment.doctor_name}
            {mode.kind === 'reschedule' &&
              ` (now ${formatShortDay(mode.appointment.slot_start)} at ${formatTime(mode.appointment.slot_start)})`}
            . Choose a free Slot.
          </span>
          <Button variant="ghost" size="sm" onClick={() => setParams({})}>
            Stop
          </Button>
        </div>
      )}
      {mode.kind === 'book' && mode.patient && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-accent px-4 py-2 text-sm">
          <span>
            Booking for <span className="font-medium">{mode.patient.name}</span>. Choose a free Slot.
          </span>
          <Button variant="ghost" size="sm" onClick={() => setParams({})}>
            Any Patient
          </Button>
        </div>
      )}

      {notice && (
        <Notice>
          {notice}{' '}
          <Link to={receptionPaths.today} className="underline">
            Today's appointments
          </Link>
        </Notice>
      )}
      <FormError message={loadError} />
      {!target && <FormError message={error} />}

      {clinic && doctors && anchor && (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Doctor">
            {[...(view === 'day' ? [{ id: 'all', name: 'All doctors' }] : []), ...doctors].map((d) => {
              const on = view === 'day' && doctorFilter === 'all' ? d.id === 'all' : d.id === visibleDoctors[0]?.id
              return (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={on}
                  disabled={locked}
                  onClick={() => setDoctorFilter(String(d.id))}
                  className={cn(
                    'min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed',
                    on ? 'border-primary bg-accent text-accent-foreground' : 'border-input bg-card hover:bg-accent disabled:opacity-50',
                  )}
                >
                  {d.name}
                </button>
              )
            })}
          </div>

          {visibleDoctors.length === 0 ? (
            <Empty>{locked ? 'This doctor is no longer taking appointments.' : 'No doctors are taking appointments.'}</Empty>
          ) : ready ? (
            <SlotGrid
              columns={
                view === 'day'
                  ? visibleDoctors.map((doctor) => ({ key: String(doctor.id), day: anchor, doctor, label: doctor.name, detail: doctor.specialty }))
                  : days.map((day) => ({
                      key: day,
                      day,
                      doctor: visibleDoctors[0],
                      label: formatShortDay(day),
                      detail: day === clinic.today ? 'Today' : undefined,
                      onOpen: () => (setAnchor(day), setView('day'), !locked && setDoctorFilter('all')),
                    }))
              }
              data={data}
              locked={locked}
              onSlot={openSlot}
            />
          ) : (
            !loadError && <Loading />
          )}
          <p className="text-sm text-muted-foreground">
            White spaces are free Slots: choose one to book it. Grey ones can't be booked: the doctor is away, or the time is past or
            more than {clinic.booking_window_days} days ahead.
          </p>
        </>
      )}

      <ConfirmDialog
        open={target !== null}
        wide={mode.kind === 'book' && !mode.patient}
        title={mode.kind === 'reschedule' ? 'Move this appointment?' : 'Book this Slot?'}
        confirmLabel={mode.kind === 'reschedule' ? 'Confirm new time' : 'Confirm booking'}
        confirmDisabled={mode.kind !== 'reschedule' && !patientFor}
        busy={busy}
        onConfirm={() => void confirm()}
        onCancel={closeDialog}
      >
        {target && (
          <>
            <p>
              <span className="font-medium">{target.doctor.name}</span> ({target.doctor.specialty})
            </p>
            {mode.kind === 'reschedule' && (
              <p className="text-muted-foreground line-through">
                {formatLongDate(mode.appointment.slot_start)} at {formatTime(mode.appointment.slot_start)}
              </p>
            )}
            <p className="font-medium">
              {formatLongDate(target.slot.start)} at {formatTime(target.slot.start)}
            </p>
            {mode.kind === 'reschedule' && <p>Patient: {mode.appointment.patient_name}</p>}
            {mode.kind === 'rebook' && <PatientLine patient={mode.patient} className="rounded-lg border bg-muted/40 p-3" />}
            {mode.kind === 'book' && (
              <div className="space-y-2 pt-1">
                <p className="font-medium">Patient</p>
                <PatientPicker selected={picked} onSelect={pickPatient} />
              </div>
            )}
            <FormError message={error} />
          </>
        )}
      </ConfirmDialog>
    </section>
  )
}

type SlotHandler = (doctor: Doctor, slot: Slot) => void

/** One Doctor on one day. `onOpen` makes the heading a way into that day. */
type Column = { key: string; day: string; doctor: Doctor; label: string; detail?: string; onOpen?: () => void }

const BLOCKS: Record<Appointment['status'], string> = {
  Booked: 'bg-primary text-primary-foreground',
  Completed: 'bg-[#e3ecfb] text-[#1c4a8c]',
  'No-show': 'bg-[#fdeccb] text-[#7a4b00]',
  Cancelled: '',
}

/** A line per 15 minutes that any column uses; bookings are solid, free Slots blank. */
function SlotGrid({ columns, data, locked, onSlot }: { columns: Column[]; data: Data; locked: boolean; onSlot: SlotHandler }) {
  const filled = columns.map((column) => ({
    ...column,
    appointments: new Map(
      data.appointments
        .filter((a) => a.doctor_id === column.doctor.id && dateOf(a.slot_start) === column.day)
        .map((a) => [timeOf(a.slot_start), a]),
    ),
    slots: new Map(
      (data.slots.get(column.doctor.id) ?? []).filter((s) => dateOf(s.start) === column.day).map((s) => [timeOf(s.start), s]),
    ),
  }))
  const times = [...new Set(filled.flatMap((c) => [...c.appointments.keys(), ...c.slots.keys()]))].sort()

  if (times.length === 0) return <Empty>{locked ? 'No free Slots here. Try other days.' : 'No free Slots or appointments here.'}</Empty>

  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full min-w-max table-fixed border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 w-20 border-b bg-card">
              <span className="sr-only">Time</span>
            </th>
            {filled.map((c) => (
              <th key={c.key} scope="col" className="w-32 border-b border-l px-2 py-2.5 font-semibold">
                {c.onOpen ? (
                  <button type="button" onClick={c.onOpen} title="See every doctor on this day" className="min-h-8 w-full rounded-md hover:bg-accent">
                    {c.label}
                  </button>
                ) : (
                  c.label
                )}
                {c.detail && <span className="block text-xs font-normal text-muted-foreground">{c.detail}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {times.map((t, row) => {
            // A darker line starts each hour, and marks a break in the day.
            const line = row === 0 ? '' : t.endsWith(':00') || minutes(t) - minutes(times[row - 1]) > 15 ? 'border-t border-t-input' : 'border-t'
            return (
              <tr key={t}>
                <th
                  scope="row"
                  className={cn('sticky left-0 z-10 bg-card pr-2.5 text-right text-xs font-normal whitespace-nowrap text-muted-foreground tabular-nums', line)}
                >
                  {formatTime(`2000-01-01T${t}:00`)}
                </th>
                {filled.map((c) => {
                  const appointment = c.appointments.get(t)
                  const slot = c.slots.get(t)
                  return (
                    <td key={c.key} className={cn('h-9 border-l p-0.5', line, !appointment && !slot && 'bg-muted')}>
                      {appointment ? (
                        <div
                          title={`${formatTime(appointment.slot_start)} ${appointment.patient_name}, ${appointment.status}`}
                          className={cn('truncate rounded-md px-2 py-1.5 text-xs font-semibold', BLOCKS[appointment.status])}
                        >
                          {appointment.patient_name}
                          {appointment.status !== 'Booked' && `, ${appointment.status}`}
                        </div>
                      ) : slot ? (
                        <button
                          type="button"
                          onClick={() => onSlot(c.doctor, slot)}
                          aria-label={`Book ${c.doctor.name} on ${formatShortDay(slot.start)} at ${formatTime(slot.start)}`}
                          className="block h-8 w-full rounded-md text-xs font-semibold text-accent-foreground hover:bg-accent focus-visible:bg-accent"
                        >
                          <span className="opacity-0 [button:hover>&]:opacity-100 [button:focus-visible>&]:opacity-100">
                            {formatTime(slot.start)}
                          </span>
                        </button>
                      ) : null}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
