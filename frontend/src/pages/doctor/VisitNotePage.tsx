import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft, Check, History, Loader2, Sparkles } from 'lucide-react'

import { roleHome } from '@/auth/roles'
import { FormError } from '@/components/AuthLayout'
import { Empty, Loading, PageHeader } from '@/components/page'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { api, errorMessage } from '@/lib/api'
import { formatLongDate, formatTime, type Appointment } from '@/lib/clinic'
import {
  MAX_CONSULTATION_NOTE,
  doctorPaths,
  emptySoap,
  generateSoapDraft,
  soapSections,
  type SavedVisitNote,
  type SoapForm,
} from '@/lib/visitNotes'

/** Write and save the Visit Note for one of the Doctor's own Booked Appointments.
 *
 * MA-23: type or paste the Consultation Note, "Generate SOAP Draft" fills the four
 * sections, the Doctor edits them, and "Approve and save" saves exactly what is in the
 * fields. The draft itself is never stored. Saving marks the Appointment Completed; it
 * cannot be saved twice. */
export function VisitNotePage() {
  const appointmentId = Number(useParams().appointmentId)
  const navigate = useNavigate()
  const [appointment, setAppointment] = useState<Appointment | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [form, setForm] = useState<SoapForm>(emptySoap)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [drafting, setDrafting] = useState(false)
  const [draftError, setDraftError] = useState<string | null>(null)
  const [drafted, setDrafted] = useState(false)

  useEffect(() => {
    let current = true
    api.get<Appointment>(`/appointments/${appointmentId}`).then(
      (a) => current && setAppointment(a),
      () => current && setLoadError('Could not load the appointment.'),
    )
    return () => {
      current = false
    }
  }, [appointmentId])

  const generate = async () => {
    if (!note.trim()) {
      setDraftError('Type or paste the Consultation Note first.')
      return
    }
    const hasText = Object.values(form).some((part) => part.trim())
    if (hasText && !window.confirm('Replace what is in the four sections with a new draft?')) return
    setDrafting(true)
    setDraftError(null)
    try {
      setForm(await generateSoapDraft(appointmentId, note))
      setError(null)
      setDrafted(true)
    } catch (err) {
      setDraftError(errorMessage(err) ?? 'Could not generate the draft. Try again, or write the note yourself.')
    } finally {
      setDrafting(false)
    }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!form.plan.trim()) {
      setError('Write the Plan: it is what the Patient sees.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const saved = await api.post<SavedVisitNote>(`/appointments/${appointmentId}/visit-note`, form)
      void navigate(roleHome.Doctor, {
        state: { notice: `Visit Note saved. ${saved.appointment.patient_name}'s appointment is Completed.` },
      })
    } catch (err) {
      setError(errorMessage(err) ?? 'Could not save the Visit Note. Nothing was changed; try again.')
      setBusy(false)
    }
  }

  const back = (
    <Button variant="outline" asChild>
      <Link to={roleHome.Doctor}>
        <ArrowLeft /> Back to my day
      </Link>
    </Button>
  )

  if (!appointment) {
    return (
      <section className="space-y-6">
        <PageHeader title="Visit note" action={back} />
        {loadError ? <FormError message={loadError} /> : <Loading />}
      </section>
    )
  }

  return (
    <section className="space-y-6">
      <PageHeader
        title={appointment.patient_name}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {formatLongDate(appointment.slot_start)} at {formatTime(appointment.slot_start)}
            <StatusBadge status={appointment.status} cancelledBy={appointment.cancelled_by} />
          </span>
        }
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild>
              <Link to={doctorPaths.patientHistory(appointment.patient_id)}>
                <History /> History
              </Link>
            </Button>
            {back}
          </div>
        }
      />

      {appointment.status !== 'Booked' ? (
        <Empty>Only Booked appointments take a visit note. This one is {appointment.status}.</Empty>
      ) : (
        <form className="grid items-start gap-6 lg:grid-cols-[1fr_1.4fr]" onSubmit={submit} noValidate>
          <section className="space-y-3.5 rounded-xl bg-muted p-4 max-lg:border sm:p-5">
            <h2 className="text-lg font-semibold">Your notes</h2>
            <div className="space-y-1.5">
              <Label htmlFor="consultation-note">Consultation note</Label>
              <Textarea
                id="consultation-note"
                aria-describedby="consultation-hint"
                rows={9}
                maxLength={MAX_CONSULTATION_NOTE}
                value={note}
                onChange={(e) => (setNote(e.target.value), setDraftError(null))}
              />
              <p id="consultation-hint" className="text-sm text-muted-foreground">
                Type or paste your notes from the visit. The assistant drafts the four sections from them; nothing is saved until you
                approve.
              </p>
            </div>
            <FormError message={draftError} />
            <Button type="button" variant="outline" disabled={drafting || busy} onClick={() => void generate()}>
              {drafting ? <Loader2 className="animate-spin" /> : <Sparkles />}
              Generate SOAP draft
            </Button>
          </section>

          <section className="space-y-3.5">
            <h2 className="text-lg font-semibold">{drafted ? 'SOAP draft' : 'Visit note'}</h2>
            {drafted && (
              <p role="status" className="rounded-lg bg-[#fdeccb] px-3.5 py-2.5 text-sm text-[#5f3b00]">
                AI draft. Check and edit every section. Only what you approve is saved.
              </p>
            )}
            {soapSections.map(({ key, label, hint }) => (
              <div key={key} className="space-y-1.5">
                <Label htmlFor={`soap-${key}`}>
                  {label}
                  {key === 'plan' && ' (the patient sees this)'}
                </Label>
                <Textarea
                  id={`soap-${key}`}
                  rows={key === 'plan' ? 4 : 3}
                  maxLength={5000}
                  placeholder={hint}
                  value={form[key]}
                  onChange={(e) => (setForm({ ...form, [key]: e.target.value }), setError(null))}
                />
              </div>
            ))}
            <FormError message={error} />
            <p className="text-sm text-muted-foreground">
              Approving saves the note as written above under your name and marks the appointment Completed. It cannot be edited after.
            </p>
            <Button type="submit" disabled={busy || drafting}>
              {busy ? <Loader2 className="animate-spin" /> : <Check />}
              Approve and save
            </Button>
          </section>
        </form>
      )}
    </section>
  )
}
