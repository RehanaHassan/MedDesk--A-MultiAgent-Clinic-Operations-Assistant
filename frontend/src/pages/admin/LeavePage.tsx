import { useEffect, useRef, useState, type FormEvent } from 'react'
import { CalendarOff, Loader2, Trash2 } from 'lucide-react'

import { FormError } from '@/components/AuthLayout'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Avatar, Loading, Notice, PageHeader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { api, errorMessage, fieldErrors } from '@/lib/api'
import { formatLongDate, formatShortDay, formatTime, type Clinic } from '@/lib/clinic'
import type { AdminDoctor, Impact } from '@/lib/staff'
import { cn } from '@/lib/utils'

/** GET /leave entry. Dates are clinic dates, inclusive. */
type Leave = {
  id: number
  doctor_id: number | null
  doctor_name: string | null
  clinic_wide: boolean
  start_date: string
  end_date: string
  reason: string
}

type LeaveForm = { doctor_id: string; start_date: string; end_date: string; reason: string }

const ALL_DOCTORS = 'all'

const body = (form: LeaveForm) => ({
  doctor_id: form.doctor_id === ALL_DOCTORS ? null : Number(form.doctor_id),
  start_date: form.start_date,
  end_date: form.end_date,
  reason: form.reason,
})

function dates(leave: Pick<Leave, 'start_date' | 'end_date'>): string {
  return leave.start_date === leave.end_date
    ? formatLongDate(leave.start_date)
    : `${formatShortDay(leave.start_date)} – ${formatLongDate(leave.end_date)}`
}

/** Stories 21, 55-57: Leave for one Doctor or a clinic-wide holiday. Before saving, the
 * Admin sees which Booked Appointments it cancels; saving cancels them (Cancelled by the
 * Clinic), emails the Patients and lists them for the Receptionist to rebook. */
export function LeavePage() {
  const [leave, setLeave] = useState<Leave[] | null>(null)
  const [doctors, setDoctors] = useState<AdminDoctor[]>([])
  const [today, setToday] = useState('')
  const [includePast, setIncludePast] = useState(false)
  const [version, setVersion] = useState(0)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [removing, setRemoving] = useState<Leave | null>(null)
  const [removeBusy, setRemoveBusy] = useState(false)
  const [removeError, setRemoveError] = useState<string | null>(null)

  useEffect(() => {
    let current = true
    Promise.all([api.get<AdminDoctor[]>('/doctors'), api.get<Clinic>('/clinic')]).then(
      ([list, clinic]) => {
        if (!current) return
        setDoctors(list.filter((d) => d.active !== false))
        setToday(clinic.today)
      },
      () => current && setLoadError('Could not load the Doctors. Refresh the page to try again.'),
    )
    return () => {
      current = false
    }
  }, [])

  useEffect(() => {
    let current = true
    api.get<Leave[]>(`/leave${includePast ? '?include_past=true' : ''}`).then(
      (list) => current && setLeave(list),
      () => current && setLoadError('Could not load the Leave list. Refresh the page to try again.'),
    )
    return () => {
      current = false
    }
  }, [includePast, version])

  const remove = async () => {
    if (!removing) return
    setRemoveBusy(true)
    setRemoveError(null)
    try {
      await api.delete(`/leave/${removing.id}`)
      setNotice(`Leave removed. Those days can be booked again; appointments it cancelled stay cancelled.`)
      setRemoving(null)
      setVersion((v) => v + 1)
    } catch (err) {
      setRemoveError(errorMessage(err) ?? 'Could not remove the Leave. Try again.')
    } finally {
      setRemoveBusy(false)
    }
  }

  return (
    <section className="space-y-6">
      <PageHeader title="Leave and holidays" subtitle="Nobody can book a doctor on days they are away." />

      <Notice>{notice}</Notice>
      <FormError message={loadError} />

      <AddLeaveForm
        doctors={doctors}
        today={today}
        onSaved={(message) => {
          setNotice(message)
          setVersion((v) => v + 1)
        }}
        onStart={() => setNotice(null)}
      />

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">{includePast ? 'All Leave' : 'Current and upcoming Leave'}</h2>
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input type="checkbox" checked={includePast} onChange={(e) => setIncludePast(e.target.checked)} />
            Show past Leave
          </label>
        </div>
        {!leave && !loadError && (
          <Loading />
        )}
        {leave?.length === 0 && <p className="text-sm text-muted-foreground">No Leave planned.</p>}
        {leave && leave.length > 0 && (
          <ul className="divide-y rounded-xl border bg-card">
            {leave.map((item) => (
              <li key={item.id} className="flex items-center gap-3.5 p-4 sm:px-5">
                <Avatar name={item.doctor_name ?? 'All Doctors'} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {item.clinic_wide ? 'Clinic holiday (all Doctors)' : item.doctor_name}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {dates(item)}
                    {item.reason && ` · ${item.reason}`}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove Leave: ${item.clinic_wide ? 'Clinic holiday' : item.doctor_name}, ${dates(item)}`}
                  onClick={() => (setNotice(null), setRemoveError(null), setRemoving(item))}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={removing !== null}
        title="Remove this Leave?"
        confirmLabel="Remove Leave"
        cancelLabel="Keep it"
        destructive
        busy={removeBusy}
        onConfirm={() => void remove()}
        onCancel={() => setRemoving(null)}
      >
        <p>
          {removing && (removing.clinic_wide ? 'Clinic holiday' : removing.doctor_name)}, {removing && dates(removing)}.
        </p>
        <p>Those days can be booked again. Appointments it cancelled stay cancelled; the Receptionist rebooks them.</p>
        <FormError message={removeError} />
      </ConfirmDialog>
    </section>
  )
}

function AddLeaveForm({
  doctors,
  today,
  onSaved,
  onStart,
}: {
  doctors: AdminDoctor[]
  today: string
  onSaved: (message: string) => void
  onStart: () => void
}) {
  const empty: LeaveForm = { doctor_id: '', start_date: '', end_date: '', reason: '' }
  const [form, setForm] = useState<LeaveForm>(empty)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [impact, setImpact] = useState<Impact | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  // The review was of the old answers, so any change closes it.
  const set = (key: keyof LeaveForm) => (event: { target: { value: string } }) => {
    setImpact(null)
    setForm((f) => {
      const next = { ...f, [key]: event.target.value }
      if (key === 'start_date' && (!f.end_date || f.end_date < next.start_date)) next.end_date = next.start_date
      return next
    })
  }

  // Bring the review to whoever is reading: it opens below the button they pressed.
  const reviewRef = useRef<HTMLElement>(null)
  useEffect(() => {
    if (impact) reviewRef.current?.focus()
  }, [impact])

  const failed = (err: unknown, show: (message: string) => void) => {
    const byField = fieldErrors(err)
    if (Object.keys(byField).length) setErrors(byField)
    else show(errorMessage(err) ?? 'Something went wrong. Try again.')
  }

  /** Step 1: show what it would cancel. Nothing changes yet. */
  const review = async (event: FormEvent) => {
    event.preventDefault()
    onStart()
    setErrors({})
    setError(null)
    const missing: Record<string, string> = {}
    if (!form.doctor_id) missing.doctor_id = 'Choose a Doctor, or All Doctors for a clinic holiday.'
    if (!form.start_date) missing.start_date = 'Choose the first day.'
    if (!form.end_date) missing.end_date = 'Choose the last day.'
    if (Object.keys(missing).length) return setErrors(missing)
    setBusy(true)
    try {
      setSaveError(null)
      setImpact(await api.post<Impact>('/leave/preview', body(form)))
    } catch (err) {
      failed(err, setError)
    } finally {
      setBusy(false)
    }
  }

  /** Step 2: confirmed. Save the Leave and cancel the Appointments in one go. */
  const save = async () => {
    setBusy(true)
    setSaveError(null)
    try {
      const result = await api.post<{ leave: Leave; cancelled: Impact }>('/leave', body(form))
      const who = result.leave.clinic_wide ? 'Clinic holiday' : `Leave for ${result.leave.doctor_name}`
      const count = result.cancelled.count
      onSaved(
        `${who} is saved for ${dates(result.leave)}.` +
          (count
            ? ` ${count} appointment${count === 1 ? ' was' : 's were'} cancelled by the Clinic; the Patients are emailed and the Receptionist can rebook them.`
            : ' No appointments were affected.'),
      )
      setImpact(null)
      setForm(empty)
    } catch (err) {
      failed(err, setSaveError)
    } finally {
      setBusy(false)
    }
  }

  const invalid = (key: keyof LeaveForm) => ({ 'aria-invalid': Boolean(errors[key]) || undefined })
  const message = (key: keyof LeaveForm) => errors[key] && <p className="text-sm text-destructive">{errors[key]}</p>
  const count = impact?.count ?? 0
  const clinicWide = form.doctor_id === ALL_DOCTORS
  const oneDay = form.start_date === form.end_date

  return (
    <form className="space-y-4 rounded-xl border bg-card p-4 sm:p-6" onSubmit={review} noValidate>
      <h2 className="font-semibold">Add Leave</h2>
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="leave-doctor">Who</Label>
          <Select id="leave-doctor" value={form.doctor_id} onChange={set('doctor_id')} {...invalid('doctor_id')}>
            <option value="" disabled>
              Choose…
            </option>
            <option value={ALL_DOCTORS}>All Doctors (clinic holiday)</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
          {message('doctor_id')}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="leave-from">First day</Label>
          <Input id="leave-from" type="date" min={today} value={form.start_date} onChange={set('start_date')} {...invalid('start_date')} />
          {message('start_date')}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="leave-to">Last day</Label>
          <Input id="leave-to" type="date" min={form.start_date || today} value={form.end_date} onChange={set('end_date')} {...invalid('end_date')} />
          {message('end_date')}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="leave-reason">Reason (optional)</Label>
          <Input id="leave-reason" maxLength={200} placeholder="Conference" value={form.reason} onChange={set('reason')} {...invalid('reason')} />
          {message('reason')}
        </div>
      </fieldset>
      <FormError message={error} />
      {!impact && (
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <CalendarOff />}
          Review and add
        </Button>
      )}

      {impact && (
        <section
          ref={reviewRef}
          tabIndex={-1}
          aria-labelledby="leave-review"
          className={cn('space-y-3.5 rounded-xl border p-4 outline-none sm:p-5', count ? 'border-[#efb4ad] bg-[#fff6f5]' : 'bg-accent')}
        >
          <div className="space-y-1">
            <h3 id="leave-review" className={cn('text-lg font-semibold', count > 0 && 'text-[#96221a]')}>
              {count ? `This cancels ${count} booked appointment${count === 1 ? '' : 's'}` : 'No booked appointments are affected'}
            </h3>
            <p>
              {clinicWide ? 'All doctors' : doctors.find((d) => String(d.id) === form.doctor_id)?.name},{' '}
              {dates({ start_date: form.start_date, end_date: form.end_date })}.
              {count > 0 &&
                ' Patients with an email are told, and the receptionist will see them on the rebook list. Nothing is rebooked automatically.'}
            </p>
          </div>
          {count > 0 && (
            <ul className="flex max-h-56 flex-wrap gap-2 overflow-y-auto">
              {impact.appointments.map((a) => (
                <li key={`${a.doctor_name}-${a.slot_start}`} className="rounded-lg border border-[#efcfcb] bg-card px-3.5 py-2 text-sm font-semibold">
                  {!oneDay && `${formatShortDay(a.slot_start)}, `}
                  {formatTime(a.slot_start)}
                  {clinicWide && <span className="font-normal text-muted-foreground"> {a.doctor_name}</span>}
                </li>
              ))}
            </ul>
          )}
          <FormError message={saveError} />
          <div className="flex flex-wrap gap-2.5">
            <Button type="button" variant={count ? 'destructive' : 'default'} disabled={busy} onClick={() => void save()}>
              {busy && <Loader2 className="animate-spin" />}
              {count ? `Add leave and cancel ${count}` : 'Add leave'}
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setImpact(null)}>
              Go back
            </Button>
          </div>
        </section>
      )}
    </form>
  )
}
