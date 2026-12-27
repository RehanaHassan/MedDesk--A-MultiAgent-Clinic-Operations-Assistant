/** The pieces every screen is built from (MA-32): a heading, cards, and the usual messages. */

import { useState, type ReactNode } from 'react'
import { CheckCircle2, Loader2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** The screen's heading, a line under it, and its main action beside it. */
export function PageHeader({ title, subtitle, action }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 space-y-1">
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

/** A card with an optional heading line; its children run edge to edge. */
export function Panel({ title, aside, children }: { title?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b px-4 py-3 sm:px-5">
          <h2 className="font-semibold">{title}</h2>
          {aside && <div className="text-sm text-muted-foreground">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  )
}

/** One line of a Panel's list: who, about what, and the actions, which wrap on a phone. */
export function PersonRow({
  name,
  detail,
  lead,
  children,
  className,
}: {
  name: string
  detail?: ReactNode
  /** Before the person: a time. */
  lead?: ReactNode
  /** After the person: a status and actions. */
  children?: ReactNode
  className?: string
}) {
  return (
    <li className={cn('flex flex-wrap items-center gap-x-3.5 gap-y-2.5 px-4 py-3 sm:px-5', className)}>
      {lead && <span className="w-full font-semibold tabular-nums sm:w-20">{lead}</span>}
      <Avatar name={name} />
      <div className="min-w-0 flex-1 basis-40">
        <p className="font-semibold">{name}</p>
        {detail && <div className="text-sm text-muted-foreground">{detail}</div>}
      </div>
      {children}
    </li>
  )
}

const FIRST = 5

/** A Panel for a list that may be long: the first few, then "Show all". */
export function LongPanel<T>({ title, note, items, children }: { title: string; note: string; items: T[]; children: (item: T) => ReactNode }) {
  const [all, setAll] = useState(false)
  if (items.length === 0) return null
  return (
    <Panel title={`${title} (${items.length})`} aside={note}>
      <ul className="divide-y">{(all ? items : items.slice(0, FIRST)).map(children)}</ul>
      {items.length > FIRST && (
        <div className="border-t p-2 text-center">
          <Button variant="ghost" onClick={() => setAll(!all)}>
            {all ? 'Show fewer' : `Show all ${items.length}`}
          </Button>
        </div>
      )}
    </Panel>
  )
}

function initials(name: string): string {
  const words = name.replace(/^Dr\.?\s+/i, '').split(/\s+/)
  return words
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('')
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-full bg-sidebar-accent text-xs font-semibold text-primary',
        className,
      )}
    >
      {initials(name)}
    </span>
  )
}

export function Loading({ children = 'Loading…' }: { children?: ReactNode }) {
  return (
    <p className="text-sm text-muted-foreground">
      <Loader2 className="mr-2 inline size-4 animate-spin" /> {children}
    </p>
  )
}

/** What just succeeded, read out by screen readers. */
export function Notice({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <p role="status" className="flex items-start gap-2 rounded-lg border border-primary/30 bg-accent px-3 py-2.5 text-sm text-accent-foreground">
      <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> <span>{children}</span>
    </p>
  )
}

/** Nothing to list yet. */
export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed bg-card p-6 text-center text-muted-foreground">{children}</p>
}
