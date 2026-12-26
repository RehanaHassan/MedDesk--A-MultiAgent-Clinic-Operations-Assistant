import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowLeft, CheckCircle2 } from 'lucide-react'

import { roleHome } from '@/auth/roles'
import { FormError } from '@/components/AuthLayout'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Avatar, Empty, Loading, PageHeader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { api, errorCode, errorMessage } from '@/lib/api'
import {
  dateOf,
  formatDay,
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
import { cn } from '@/lib/utils'

/** Booking-rule refusals in a Patient's words (the API's own messages are written for any Role). */
const PATIENT_MESSAGES: Record<string, string> = {
  slot_taken: 'Someone has just booked that time. Please choose another.',
  slot_in_past: 'That time has already passed. Please choose a later one.',
  slot_too_far_ahead: 'Appointments can be booked up to 14 days ahead. Please choose an earlier day.',
  outside_schedule: 'The Doctor is not seeing patients at that time. Please choose one of the times shown.',
  doctor_on_leave: 'The Doctor is on leave that day. Please choose another day.',
  doctor_inactive: 'This Doctor is no longer taking appointments. Please choose another Doctor.',
  same_doctor_same_day:
    'You already have an appointment with this Doctor that day. Reschedule that one instead, or choose another day.',
  same_slot: 'Your appointment is already at that time. Choose a different time to move it.',
  slot_started: 'This appointment has already started, so it can no longer be moved.',
  not_booked: 'This appointment was cancelled or has already taken place, so it can no longer be moved.',
  profile_incomplete: 'Please complete your profile before booking.',
}

/** Refusals that mean "this Slot is no longer free": reload the Slots and choose again. */
const STALE_SLOT = new Set(['slot_taken', 'slot_in_past', 'slot_too_far_ahead', 'outside_schedule', 'doctor_on_leave'])

/**
 * Story 18 (and 9 on screen): Doctor -> day -> free Slot -> Confirmation -> result.
 * With ?reschedule=<id> the Doctor is fixed and the chosen Slot moves that Appointment.
 */
export function BookPage() {
  const [params] = useSearchParams()
  const rescheduleId = params.get('reschedule')

  const [clinic, setClinic] = useState<Clinic | null>(null)
  const [doctors, setDoctors] = useState<Doctor[] | null>(null)
  const [moving, setMoving] = useState<Appointment | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [doctor, setDoctor] = useState<Doctor | null>(null)
  const [slots, setSlots] = useState<{ doctorId: number; version: number; list: Slot[] } | null>(null)
  const [slotsVersion, setSlotsVersion] = useState(0)
  const [chosenDay, setDay] = useState<string | null>(null)
  const [slot, setSlot] = useState<Slot | null>(null)

  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<Appointment | null>(null)

  // Clinic, Doctors and (when rescheduling) the Appointment being moved.
  useEffect(() => {
    let current = true
    Promise.all([
      api.get<Clinic>('/clinic'),
      api.get<Doctor[]>('/doctors'),
      rescheduleId ? api.get<Appointment>(`/appointments/${rescheduleId}`) : Promise.resolve(null),
    ]).then(
      ([c, ds, appointment]) => {
        if (!current) return
        setClinic(c)
        setDoctors(ds)
        if (appointment) {
          setMoving(appointment)
          setDoctor({ id: appointment.doctor_id, name: appointment.doctor_name, specialty: appointment.specialty })
        }
      },
      () => current && setLoadError('Could not load the booking screen. Refresh the page to try again.'),
    )
    return () => {
      current = false
    }
  }, [rescheduleId])

  // Free Slots for the chosen Doctor over the whole booking window.
  useEffect(() => {
    if (!doctor) return
    let current = true
    api.get<Slots>(`/slots?doctor_id=${doctor.id}`).then(
      (result) => current && setSlots({ doctorId: doctor.id, version: slotsVersion, list: result.slots }),
      () => current && setLoadError('Could not load free times. Try again.'),
    )
    return () => {
      current = false
    }
  }, [doctor, slotsVersion])

  const slotsReady = slots !== null && doctor !== null && slots.doctorId === doctor.id && slots.version === slotsVersion
  const byDay = useMemo(() => {
    const map = new Map<string, Slot[]>()
    if (slotsReady) for (const s of slots.list) map.set(dateOf(s.start), [...(map.get(dateOf(s.start)) ?? []), s])
    return map
  }, [slots, slotsReady])
  const days = clinic ? nextDays(clinic.today, clinic.booking_window_days + 1) : []

  // The chosen day, or the first with a free time.
  const day = chosenDay && byDay.has(chosenDay) ? chosenDay : (days.find((d) => byDay.has(d)) ?? null)
  const times = day ? (byDay.get(day) ?? []) : []

  const chooseDoctor = (d: Doctor | null) => {
    setDoctor(d)
    setDay(null)
    setSlot(null)
    setError(null)
  }

  const chooseDay = (d: string) => {
    setDay(d)
    setSlot(null)
    setError(null)
  }

  const confirm = async () => {
    if (!doctor || !slot) return
    setBusy(true)
    setError(null)
    try {
      const appointment = moving
        ? await api.post<Appointment>(`/appointments/${moving.id}/reschedule`, { new_slot_start: slot.start })
        : await api.post<Appointment>('/appointments', { doctor_id: doctor.id, slot_start: slot.start })
      setDone(appointment)
    } catch (err) {
      setError(PATIENT_MESSAGES[errorCode(err) ?? ''] ?? errorMessage(err) ?? 'Something went wrong. Nothing was changed; try again.')
      if (STALE_SLOT.has(errorCode(err) ?? '')) {
        setSlot(null)
        setSlotsVersion((v) => v + 1)
      }
    } finally {
      setConfirming(false)
      setBusy(false)
    }
  }

  if (done) {
    return (
      <section className="max-w-md space-y-6 max-lg:mx-auto">
        <div className="space-y-4 rounded-2xl border bg-card p-6 text-center">
          <CheckCircle2 className="mx-auto size-10 text-primary" />
          <h1 className="text-xl font-semibold">{moving ? 'Appointment moved' : 'Appointment booked'}</h1>
          <p>
            <span className="font-medium">{done.doctor_name}</span> ({done.specialty})
            <br />
            {formatLongDate(done.slot_start)} at {formatTime(done.slot_start)}
          </p>
          <p className="text-sm text-muted-foreground">If you gave an email, a confirmation is on its way.</p>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button asChild>
              <Link to={roleHome.Patient}>My appointments</Link>
            </Button>
            {!moving && (
              <Button variant="outline" onClick={() => (setDone(null), setSlot(null), setSlotsVersion((v) => v + 1))}>
                Book another
              </Button>
            )}
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="max-w-3xl space-y-6">
      <PageHeader
        title={moving ? 'Move your visit' : 'Book a visit'}
        subtitle={moving && `Now ${formatDay(moving.slot_start)} at ${formatTime(moving.slot_start)}. Choose a new time.`}
        action={
          moving && (
            <Button variant="outline" asChild>
              <Link to={roleHome.Patient}>
                <ArrowLeft /> My appointments
              </Link>
            </Button>
          )
        }
      />

      <FormError message={loadError} />
      {(!clinic || !doctors) && !loadError && <Loading />}

      {clinic && doctors && !doctor && (
        <Step title="Choose a doctor">
          {doctors.length === 0 ? (
            <Empty>No doctors are taking appointments right now.</Empty>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {doctors.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => chooseDoctor(d)}
                  className="rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary/60 hover:bg-accent"
                >
                  <DoctorLine doctor={d} />
                </button>
              ))}
            </div>
          )}
        </Step>
      )}

      {clinic && doctor && (
        <>
          <div className="flex items-center justify-between gap-3 rounded-xl border bg-card p-4">
            <DoctorLine doctor={doctor} />
            {!moving && (
              <Button variant="ghost" className="text-primary" aria-label="Change doctor" onClick={() => chooseDoctor(null)}>
                Change
              </Button>
            )}
          </div>

          {!slotsReady ? (
            !loadError && <Loading>Finding free times…</Loading>
          ) : !day ? (
            <Empty>No free times in the next {clinic.booking_window_days} days.</Empty>
          ) : (
            <>
              <Step title="Day">
                <div className="-mx-1 flex gap-2 overflow-x-auto p-1">
                  {days.map((d) => {
                    const free = byDay.get(d)?.length ?? 0
                    const [weekday, ...date] = formatShortDay(d).replace(',', '').split(' ')
                    return (
                      <button
                        key={d}
                        type="button"
                        disabled={free === 0}
                        aria-pressed={day === d}
                        aria-label={`${formatDay(d)}, ${free ? `${free} free times` : 'no free times'}`}
                        onClick={() => chooseDay(d)}
                        className={cn(
                          'flex min-h-16 min-w-[4.5rem] shrink-0 flex-col items-center justify-center rounded-xl border border-input px-2 text-sm font-semibold transition-colors',
                          'disabled:cursor-not-allowed disabled:border-border disabled:bg-muted disabled:text-muted-foreground',
                          day === d ? 'border-primary bg-primary text-primary-foreground' : 'bg-card enabled:hover:bg-accent',
                        )}
                      >
                        <span>{d === clinic.today ? 'Today' : weekday}</span>
                        <span>{date.join(' ')}</span>
                      </button>
                    )
                  })}
                </div>
              </Step>

              {PARTS.map(({ title, from, to }) => {
                const part = times.filter((s) => s.start.slice(11, 13) >= from && s.start.slice(11, 13) < to)
                if (part.length === 0) return null
                return (
                  <Step key={title} title={title}>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                      {part.map((s) => (
                        <button
                          key={s.start}
                          type="button"
                          aria-pressed={slot?.start === s.start}
                          onClick={() => (setSlot(s), setError(null))}
                          className={cn(
                            'min-h-12 rounded-xl border text-[0.9375rem] font-semibold transition-colors',
                            slot?.start === s.start
                              ? 'border-primary bg-primary text-primary-foreground'
                              : 'border-input bg-card hover:bg-accent',
                          )}
                        >
                          {formatTime(s.start)}
                        </button>
                      ))}
                    </div>
                  </Step>
                )
              })}
            </>
          )}

          <FormError message={error} />

          <div className="sticky bottom-(--bottom-bar) -mx-4 -mb-4 space-y-2.5 border-t bg-card px-4 py-3 sm:flex sm:items-center sm:justify-between sm:gap-4 sm:space-y-0 lg:static lg:mx-0 lg:mb-0 lg:rounded-xl lg:border">
            <p className="font-semibold">{slot ? `${formatDay(slot.start)} at ${formatTime(slot.start)}` : 'Choose a time'}</p>
            <Button className="w-full sm:w-auto" disabled={!slot} onClick={() => setConfirming(true)}>
              {moving ? 'Review new time' : 'Review booking'}
            </Button>
          </div>
        </>
      )}

      <ConfirmDialog
        open={confirming && slot !== null && doctor !== null}
        title={moving ? 'Move this appointment?' : 'Book this appointment?'}
        confirmLabel={moving ? 'Confirm new time' : 'Confirm booking'}
        busy={busy}
        onConfirm={() => void confirm()}
        onCancel={() => setConfirming(false)}
      >
        {doctor && slot && (
          <>
            <p>
              <span className="font-medium">{doctor.name}</span> ({doctor.specialty})
            </p>
            {moving && (
              <p className="text-muted-foreground line-through">
                {formatLongDate(moving.slot_start)} at {formatTime(moving.slot_start)}
              </p>
            )}
            <p className="font-medium">
              {formatLongDate(slot.start)} at {formatTime(slot.start)}
            </p>
          </>
        )}
      </ConfirmDialog>
    </section>
  )
}

const PARTS = [
  { title: 'Morning times', from: '00', to: '12' },
  { title: 'Afternoon times', from: '12', to: '17' },
  { title: 'Evening times', from: '17', to: '24' },
]

function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2.5">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  )
}

function DoctorLine({ doctor }: { doctor: Doctor }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar name={doctor.name} className="size-11 text-sm" />
      <span>
        <span className="block font-semibold">{doctor.name}</span>
        <span className="block text-sm text-muted-foreground">{doctor.specialty}</span>
      </span>
    </span>
  )
}
