import { useId, type ComponentProps, type ReactNode } from 'react'
import { Stethoscope } from 'lucide-react'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

/** The sign-in, sign-up and forgot-password pages: the form, and beside it on wide
 * screens what the Assistant does. */
export function AuthLayout({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="grid min-h-svh bg-card lg:grid-cols-2">
      <main className="flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-sm space-y-6">
          <div className="flex items-center gap-2.5 text-xl font-bold">
            <Stethoscope className="size-6 text-primary" />
            MediAssist
          </div>
          <div className="space-y-1.5">
            <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
            {subtitle && <p className="text-muted-foreground">{subtitle}</p>}
          </div>
          {children}
        </div>
      </main>
      <aside aria-label="About MediAssist" className="hidden flex-col justify-center gap-7 bg-deep p-14 text-deep-foreground lg:flex">
        <p className="max-w-md text-4xl leading-tight font-bold tracking-tight">Book, ask and manage your care by chat.</p>
        {/* An example, so it names a weekday but no date that would go out of date. */}
        <div lang="ur-Latn" className="flex max-w-md flex-col gap-3">
          <p className="max-w-[85%] self-end rounded-2xl rounded-br-sm bg-[#bfe3d6] px-4 py-3 text-[#00372b]">
            Mujhe Monday ko subah 10 baje Dr. Sara Khan ke saath appointment chahiye
          </p>
          <p className="max-w-[85%] self-start rounded-2xl rounded-bl-sm bg-card px-4 py-3 text-card-foreground">
            Appointment book ho gayi: Dr. Sara Khan, Monday, 10:00 baje.
          </p>
        </div>
        <p className="text-deep-muted">Works in English and Roman Urdu</p>
      </aside>
    </div>
  )
}

/** A labelled field of an auth form. `aside` sits opposite the label. */
export function AuthField({ label, aside, className, ...props }: ComponentProps<'input'> & { label: string; aside?: ReactNode }) {
  const id = useId()
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label htmlFor={id} className="font-semibold">
          {label}
        </Label>
        {aside}
      </div>
      <Input id={id} required className={cn('h-11 rounded-lg', className)} {...props} />
    </div>
  )
}

export function FormError({ message }: { message: string | null | undefined }) {
  if (!message) return null
  return (
    <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {message}
    </p>
  )
}

/** Google "G" mark for the sign-in button. */
export function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.94l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
    </svg>
  )
}
