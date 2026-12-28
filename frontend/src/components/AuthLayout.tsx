import { lazy, Suspense, useId, useState, useSyncExternalStore, type ComponentProps, type FocusEvent, type ReactNode } from 'react'
import { Stethoscope } from 'lucide-react'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

// Three.js is large, so only these pages load it, after the form is on screen.
const ClinicScene = lazy(() => import('@/components/clinic-scene/ClinicScene'))

const wideScreen = window.matchMedia('(min-width: 64rem)')
const onWideScreenChange = (notify: () => void) => {
  wideScreen.addEventListener('change', notify)
  return () => wideScreen.removeEventListener('change', notify)
}

type AuthLayoutProps = {
  title: string
  subtitle?: string
  /** The line on the side panel. */
  message: string
  /** Shows the clinic in the evening, with its lamps on. */
  evening?: boolean
  children: ReactNode
}

/** The sign-in, sign-up and forgot-password pages: the form, and beside it on wide
 * screens a moving 3D clinic, which turns its lights down while a password is typed. */
export function AuthLayout({ title, subtitle, message, evening, children }: AuthLayoutProps) {
  const isWide = useSyncExternalStore(onWideScreenChange, () => wideScreen.matches)
  const [inPassword, setInPassword] = useState(false)
  const onFocus = (event: FocusEvent) =>
    setInPassword(event.target instanceof HTMLInputElement && event.target.type === 'password')
  return (
    <div className="grid min-h-svh bg-card lg:grid-cols-2">
      <main onFocus={onFocus} onBlur={() => setInPassword(false)} className="flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-sm space-y-6">
          <div className="flex items-center gap-2.5 text-xl font-bold">
            <Stethoscope className="size-6 text-primary" />
            MedDesk
          </div>
          <div className="space-y-1.5">
            <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
            {subtitle && <p className="text-muted-foreground">{subtitle}</p>}
          </div>
          {children}
        </div>
      </main>
      {isWide && (
        <aside aria-label="About MedDesk" className="sticky top-0 h-svh overflow-hidden bg-deep text-deep-foreground">
          <Suspense>
            <ClinicScene evening={evening} dim={inPassword} />
          </Suspense>
          <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-deep from-35% to-transparent px-12 pt-40 pb-12">
            <p className="max-w-md text-4xl leading-tight font-bold tracking-tight text-balance">{message}</p>
          </div>
        </aside>
      )}
    </div>
  )
}

/** A labelled field of an auth form. `aside` sits opposite the label. */
export function AuthField({ label, aside, ...props }: ComponentProps<'input'> & { label: string; aside?: ReactNode }) {
  const id = useId()
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label htmlFor={id} className="font-semibold">
          {label}
        </Label>
        {aside}
      </div>
      <Input id={id} required {...props} />
    </div>
  )
}

export function FormError({ message }: { message: string | null | undefined }) {
  if (!message) return null
  return (
    <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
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
