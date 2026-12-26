import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { CheckCircle2, Phone } from 'lucide-react'

import { FormError } from '@/components/AuthLayout'
import { Empty, Loading, PageHeader, Panel, PersonRow } from '@/components/page'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { dateOf, formatLongDate, formatShortDay, formatTime, type Appointment, type Clinic } from '@/lib/clinic'
import { formatPhone } from '@/lib/patients'
import { receptionPaths } from '@/pages/reception/paths'

type Loaded = { cancelled: Appointment[]; upcoming: Appointment[] }

/**
 * Story 43: Appointments the Clinic cancelled (e.g. for a Doctor's Leave), newest
 * first, so the desk can call each Patient and rebook them. A Patient who already has
 * a later Booked Appointment with the same Doctor shows as Rebooked.
 */
export function ClinicCancelledPage() {
  const [data, setData] = useState<Loaded | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let current = true
    api
      .get<Clinic>('/clinic')
      .then((clinic) =>
        Promise.all([
          api.get<Appointment[]>('/appointments?cancelled_by=Clinic'),
          api.get<Appointment[]>(`/appointments?status=Booked&date_from=${clinic.today}`),
        ]),
      )
      .then(
        ([cancelled, upcoming]) => current && setData({ cancelled: [...cancelled].reverse(), upcoming }),
        () => current && setError('Could not load the list. Refresh the page to try again.'),
      )
    return () => {
      current = false
    }
  }, [])

  const rebooked = (a: Appointment) =>
    data?.upcoming.find(
      (b) => b.patient_id === a.patient_id && b.doctor_id === a.doctor_id && Date.parse(b.created_at) >= Date.parse(a.updated_at),
    )

  const days = [...new Set((data?.cancelled ?? []).map((a) => dateOf(a.slot_start)))]

  return (
    <section className="space-y-6">
      <PageHeader title="Cancelled by the clinic" subtitle="Call these patients and offer a new time." />

      <FormError message={error} />
      {!data && !error && <Loading />}

      {data?.cancelled.length === 0 && <Empty>The clinic has not cancelled any appointments.</Empty>}
      {days.map((day) => {
        const list = data!.cancelled.filter((a) => dateOf(a.slot_start) === day)
        const left = list.filter((a) => !rebooked(a))
        const doctors = [...new Set(left.map((a) => a.doctor_name))]
        return (
          <Panel
            key={day}
            title={formatLongDate(day)}
            aside={left.length === 0 ? 'All rebooked' : `${doctors.length === 1 ? `${doctors[0]}: ` : ''}${left.length} to rebook`}
          >
            <ul className="divide-y">
              {list.map((a) => {
                const again = rebooked(a)
                return (
                  <PersonRow key={a.id} name={a.patient_name} detail={`Was ${formatTime(a.slot_start)} with ${a.doctor_name}`}>
                    {a.patient_phone && (
                      <a
                        className="inline-flex min-h-11 items-center gap-1.5 font-semibold whitespace-nowrap text-primary tabular-nums hover:underline"
                        href={`tel:${a.patient_phone}`}
                      >
                        <Phone className="size-3.5" /> {formatPhone(a.patient_phone)}
                      </a>
                    )}
                    {again ? (
                      <span className="flex items-center gap-1.5 text-sm text-primary">
                        <CheckCircle2 className="size-4 shrink-0" /> Rebooked for {formatShortDay(again.slot_start)}, {formatTime(again.slot_start)}
                      </span>
                    ) : (
                      <Button asChild>
                        <Link to={`${receptionPaths.calendar}?rebook=${a.id}`}>Rebook</Link>
                      </Button>
                    )}
                  </PersonRow>
                )
              })}
            </ul>
          </Panel>
        )
      })}
    </section>
  )
}
