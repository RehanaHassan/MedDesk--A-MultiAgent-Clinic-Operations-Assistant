/** The Activity Log in plain words. The log itself stores codes ("book_appointment",
 * "doctor_id=3, slot_start=2026-12-21T10:15:00"); anything not known here still shows,
 * with its code spelled out, so no entry loses information. */

import { formatShortDay, formatTime } from '@/lib/clinic'

const ACTIONS: Record<string, string> = {
  book: 'Booked an appointment',
  reschedule: 'Moved an appointment',
  cancel: 'Cancelled an appointment',
  complete: 'Completed an appointment',
  no_show: 'Marked a No-show',
  add_visit_note: 'Saved a visit note',
  add_leave: 'Added leave',
  delete_leave: 'Removed leave',
  set_schedule: 'Changed a Weekly Schedule',
  create_staff: 'Added a staff member',
  deactivate_staff: 'Deactivated a staff member',
  update_doctor: "Changed a doctor's details",
  register: 'Created their account',
  register_walk_in: 'Registered a walk-in patient',
  update_patient: "Changed a patient's details",
  update_profile: 'Changed their profile',
  upload_reference_document: 'Uploaded a document',
  remove_reference_document: 'Removed a document',
  email_failed: 'Email could not be sent',
  generate_soap_draft: 'Drafted a visit note',
  'conversation.start': 'Started a chat',
  seed_demo_data: 'Added demo data',
  // What the Assistant did for the user, in the chat.
  book_appointment: 'Assistant: booked an appointment',
  reschedule_appointment: 'Assistant: moved an appointment',
  cancel_appointment: 'Assistant: cancelled an appointment',
  mark_no_show: 'Assistant: marked a No-show',
  register_walk_in_patient: 'Assistant: registered a walk-in patient',
  save_visit_note: 'Assistant: saved a visit note',
  check_slots: 'Assistant: looked up free times',
  get_appointment: 'Assistant: looked up an appointment',
  list_appointments: 'Assistant: listed appointments',
  list_doctors: 'Assistant: listed the doctors',
  get_patient: 'Assistant: looked up a patient',
  search_patients: 'Assistant: searched for a patient',
  search_reference_documents: 'Assistant: searched the documents',
  get_visit_history: "Assistant: read a patient's history",
}

/** "some_code" -> "Some code" */
const spellOut = (code: string) => {
  const words = code.replace(/[_.]+/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export const actionLabel = (action: string) => ACTIONS[action] ?? spellOut(action)

/** "doctor_id=3, slot_start=2026-12-21T10:15:00" -> "Dr. Hina Malik, Mon 21 Dec 10:15 AM" */
export function detailText(summary: string, doctors: Map<number, string>): string {
  if (!summary.includes('=')) return summary
  return summary
    .split(/(?:, |\|)(?=\w+=)/)
    .flatMap((part) => {
      const at = part.indexOf('=')
      const [key, value] = [part.slice(0, at), part.slice(at + 1)]
      if (value === 'None' || value === '') return []
      if (key === 'doctor_id') return [doctors.get(Number(value)) ?? `Doctor ${value}`]
      if (key === 'slot_start') return [when(value)]
      if (key.endsWith('_id')) return [`${spellOut(key.slice(0, -3))} ${value}`]
      return [`${spellOut(key)}: ${when(value)}`]
    })
    .join(', ')
}

function when(value: string): string {
  if (/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(value)) return `${formatShortDay(value)} ${formatTime(value)}`
  return /^\d{4}-\d\d-\d\d$/.test(value) ? formatShortDay(value) : value
}

/** "refused: same_doctor_same_day" -> a "Refused" label and "Same doctor same day" */
export function resultText(result: string): { label: string; reason: string; problem: boolean } {
  const match = /^(refused|failed|error)(?::\s*(.*))?$/s.exec(result)
  if (match) return { label: spellOut(match[1]), reason: spellOut((match[2] ?? '').replace(/([a-z])([A-Z])/g, '$1 $2')), problem: true }
  if (result.startsWith('success')) return { label: 'Success', reason: result.replace(/^success:?\s*/, ''), problem: false }
  return { label: 'Success', reason: result, problem: false }
}
