import type { AppointmentStatus } from '@/lib/clinic'
import { cn } from '@/lib/utils'

// MA-25: every pair is at least 4.5:1 (WCAG AA for small text); Cancelled was 4.3:1.
const styles: Record<AppointmentStatus, string> = {
  Booked: 'bg-accent text-accent-foreground',
  Completed: 'bg-[#e3ecfb] text-[#1c4a8c]',
  Cancelled: 'bg-[#f0f1f1] text-[#4d5755]',
  'No-show': 'bg-[#fdeccb] text-[#7a4b00]',
}

export function StatusBadge({ status, cancelledBy }: { status: AppointmentStatus; cancelledBy?: 'Patient' | 'Clinic' | null }) {
  const label = status === 'Cancelled' && cancelledBy === 'Clinic' ? 'Cancelled by Clinic' : status
  return <span className={cn('inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold', styles[status])}>{label}</span>
}
