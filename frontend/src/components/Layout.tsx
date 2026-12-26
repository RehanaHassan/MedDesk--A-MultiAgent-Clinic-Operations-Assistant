import { Suspense, useRef } from 'react'
import { Link, NavLink, Outlet } from 'react-router'
import { CalendarDays, FileText, Loader2, LogOut, Menu, MessageSquare, Plus, Stethoscope, UserRound, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

import { useAuth } from '@/auth/AuthProvider'
import { needsProfile, patientProfilePath, roleHome, type Me, type Role } from '@/auth/roles'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** `home` is the Role's first screen: it is current only on its exact path. */
type NavItem = { to: string; label: string; home?: boolean }

/** Each Role sees only its own screens. The Assistant is open to every Role. */
const navItems: Record<Role, NavItem[]> = {
  Patient: [
    { to: roleHome.Patient, label: 'My appointments', home: true },
    { to: `${roleHome.Patient}/book`, label: 'Book' },
    { to: `${roleHome.Patient}/visit-plans`, label: 'My visit plans' },
    { to: patientProfilePath, label: 'Profile' },
    { to: `${roleHome.Patient}/chat`, label: 'Assistant' },
  ],
  Doctor: [
    { to: roleHome.Doctor, label: 'My day', home: true },
    { to: `${roleHome.Doctor}/chat`, label: 'Assistant' },
  ],
  Receptionist: [
    { to: roleHome.Receptionist, label: 'Today', home: true },
    { to: `${roleHome.Receptionist}/calendar`, label: 'Calendar' },
    { to: `${roleHome.Receptionist}/patients`, label: 'Patients' },
    { to: `${roleHome.Receptionist}/cancelled`, label: 'Cancelled by Clinic' },
    { to: `${roleHome.Receptionist}/chat`, label: 'Assistant' },
  ],
  Admin: [
    { to: roleHome.Admin, label: 'Home', home: true },
    { to: `${roleHome.Admin}/doctors`, label: 'Doctors' },
    { to: `${roleHome.Admin}/leave`, label: 'Leave' },
    { to: `${roleHome.Admin}/staff`, label: 'Staff' },
    { to: `${roleHome.Admin}/reference-documents`, label: 'Documents' },
    { to: `${roleHome.Admin}/activity-log`, label: 'Activity log' },
    { to: `${roleHome.Admin}/chat`, label: 'Assistant' },
  ],
}

/** The Patient's bar at the bottom of a phone. Profile is in the top bar. */
const patientTabs: (NavItem & { icon: LucideIcon })[] = [
  { to: roleHome.Patient, label: 'Visits', home: true, icon: CalendarDays },
  { to: `${roleHome.Patient}/book`, label: 'Book', icon: Plus },
  { to: `${roleHome.Patient}/chat`, label: 'Assistant', icon: MessageSquare },
  { to: `${roleHome.Patient}/visit-plans`, label: 'Plans', icon: FileText },
]

/**
 * The frame around every signed-in screen (MA-31). Wide screens get a sidebar. On smaller
 * ones Patients get a bottom bar and Staff a slide-out menu, both under a slim top bar.
 * With nowhere to go yet (signed out, or a Patient completing their profile) there is
 * only the top bar.
 *
 * --bottom-bar and --frame are the heights the bottom bar and the whole frame take, for
 * screens that stick to the bottom (Book) or fill the window (the chat).
 */
export function Layout() {
  const { state, signOut } = useAuth()
  const me = state.status === 'signedIn' ? state.me : null
  const navigable = me !== null && !needsProfile(me)
  const tabs = navigable && me.role === 'Patient'

  return (
    <div
      className={cn(
        'flex min-h-svh flex-col [--frame:calc(5.5rem+var(--bottom-bar))]',
        tabs ? '[--bottom-bar:4.5rem]' : '[--bottom-bar:0rem]',
        navigable && 'lg:flex-row lg:gap-3 lg:p-3 lg:[--bottom-bar:0rem] lg:[--frame:5.25rem]',
      )}
    >
      {navigable && (
        <aside className="sticky top-3 hidden h-[calc(100svh-1.5rem)] w-56 shrink-0 flex-col overflow-y-auto px-1 py-3 lg:flex">
          <Logo me={me} className="px-3 pb-4 text-lg" />
          <NavLinks role={me.role} />
          <Account me={me} onSignOut={() => void signOut()} />
        </aside>
      )}

      <header className={cn('sticky top-0 z-20 flex h-14 items-center gap-1 border-b bg-card px-4', navigable && 'lg:hidden')}>
        {navigable && !tabs && <StaffMenu me={me} onSignOut={() => void signOut()} />}
        <Logo me={me} />
        {me && (
          <div className="ml-auto flex items-center gap-1">
            {tabs && (
              <Button variant="ghost" size="icon" asChild>
                <NavLink to={patientProfilePath} aria-label="Profile" className="aria-[current=page]:bg-accent">
                  <UserRound className="size-5" />
                </NavLink>
              </Button>
            )}
            {(tabs || !navigable) && (
              <Button variant="ghost" size="sm" onClick={() => void signOut()}>
                <LogOut /> Sign out
              </Button>
            )}
          </div>
        )}
      </header>

      <main
        className={cn(
          'w-full min-w-0 flex-1 px-4 py-4',
          navigable && 'lg:w-auto lg:rounded-2xl lg:border lg:bg-card lg:p-7',
        )}
      >
        <div className="mx-auto max-w-6xl">
          <Suspense
            fallback={
              <p className="text-sm text-muted-foreground">
                <Loader2 className="mr-2 inline size-4 animate-spin" /> Loading…
              </p>
            }
          >
            <Outlet />
          </Suspense>
        </div>
      </main>

      {tabs && <PatientTabs />}
    </div>
  )
}

function Logo({ me, className }: { me: Me | null; className?: string }) {
  return (
    <Link to={me ? roleHome[me.role] : '/'} aria-label="MediAssist home" className={cn('flex items-center gap-2 font-bold', className)}>
      <Stethoscope className="size-6 text-primary" />
      MediAssist
    </Link>
  )
}

function NavLinks({ role, onNavigate }: { role: Role; onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {navItems[role].map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.home}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'flex min-h-11 items-center rounded-lg px-3 text-[0.9375rem] font-medium text-sidebar-foreground transition-colors',
              isActive ? 'bg-sidebar-accent font-semibold text-accent-foreground' : 'hover:bg-accent',
            )
          }
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  )
}

function initials(name: string): string {
  const words = name.replace(/^Dr\.?\s+/i, '').split(/\s+/)
  return words
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('')
}

/** Who is signed in, and the way out. */
function Account({ me, onSignOut }: { me: Me; onSignOut: () => void }) {
  const name = me.name || me.email || 'Signed in'
  return (
    <div className="mt-6 space-y-3 border-t px-3 pt-4">
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sidebar-accent text-xs font-semibold text-primary"
        >
          {initials(name)}
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold" title={name}>
            {name}
          </p>
          <p className="text-xs text-muted-foreground">{me.role}</p>
        </div>
      </div>
      <Button variant="outline" size="sm" className="w-full" onClick={onSignOut}>
        <LogOut /> Sign out
      </Button>
    </div>
  )
}

/** The sidebar as a slide-out menu. The native modal dialog keeps the focus inside,
 * closes on Escape and gives the focus back to the menu button. */
function StaffMenu({ me, onSignOut }: { me: Me; onSignOut: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const close = () => dialog.current?.close()

  return (
    <>
      <Button variant="ghost" size="icon" className="-ml-2" aria-label="Open menu" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <Menu className="size-5" />
      </Button>
      <dialog
        ref={dialog}
        aria-label="Menu"
        // The dialog's own box is filled by the panel, so a click on it is on the backdrop.
        onClick={(event) => event.target === event.currentTarget && close()}
        className="m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-background text-foreground shadow-lg backdrop:bg-black/40"
      >
        <div className="flex min-h-full flex-col px-2 py-3">
          <div className="flex items-center justify-between pb-3 pl-3">
            <span className="text-lg font-bold">Menu</span>
            <Button variant="ghost" size="icon" aria-label="Close menu" onClick={close}>
              <X className="size-5" />
            </Button>
          </div>
          <NavLinks role={me.role} onNavigate={close} />
          <Account me={me} onSignOut={onSignOut} />
        </div>
      </dialog>
    </>
  )
}

function PatientTabs() {
  return (
    <nav
      aria-label="Main"
      className="sticky bottom-0 z-20 grid h-(--bottom-bar) grid-cols-4 gap-1 border-t bg-card px-2 py-1.5 lg:hidden"
    >
      {patientTabs.map(({ to, label, home, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={home}
          className={({ isActive }) =>
            cn(
              'flex flex-col items-center justify-center gap-0.5 rounded-xl text-[0.8125rem] font-semibold transition-colors',
              isActive ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:text-foreground',
            )
          }
        >
          <Icon aria-hidden className="size-5" />
          {label}
        </NavLink>
      ))}
    </nav>
  )
}
