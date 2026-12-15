'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, startTransition, useActionState, useContext, useEffect, useId, useRef, useState } from 'react';
import { cn } from 'cn';
import { CheckIcon, ChevronRightIcon, CircleAlertIcon, CircleCheckIcon, ClockIcon, CopyIcon, PrinterIcon } from 'lucide-react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { STATUS, STATUS_ICON, STATUS_TEXT } from '@/components/kit';
import { timeLeft } from '@/lib/dates.js';

/* ---------- Forms ---------- */

const FormContext = createContext({});

/** A form that calls a server action and shows the answer under its buttons. What was
    typed stays in place when something is wrong. Also works before scripts have loaded. */
export function ActionForm({ action, children, clear = false, className, ...rest }) {
  const [state, send, busy] = useActionState(action, null);
  const form = useRef(null);
  const id = useId();
  useEffect(() => { if (clear && state?.ok) form.current?.reset(); }, [clear, state]);
  const submit = (e) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget, e.nativeEvent.submitter);
    startTransition(() => send(data));
  };
  return (
    <FormContext value={{ id, form, busy }}>
      <form id={id} {...rest} ref={form} action={send} onSubmit={submit} aria-busy={busy} className={cn('grid gap-5', className)}>
        {children}
        {state?.error && !busy && <Alert variant="destructive" className="bad col-span-full w-full"><CircleAlertIcon aria-hidden="true" /><AlertDescription>{state.error}</AlertDescription></Alert>}
        {typeof state?.ok === 'string' && !busy && <Alert variant="success" role="status" className="ok col-span-full w-full"><CircleCheckIcon aria-hidden="true" /><AlertDescription>{state.ok}</AlertDescription></Alert>}
        {state?.secret && !busy && <Code text={state.secret} />}
      </form>
      {!busy && state?.below}
    </FormContext>
  );
}

/** Sends the form around it. Shows a spinner and ignores more clicks until the answer is back. */
export function Submit({ children, className, disabled, size = 'lg', ...rest }) {
  const { busy } = useContext(FormContext);
  return <Button type="submit" size={size} disabled={disabled || busy} focusableWhenDisabled={busy} className={cn('justify-self-start', size === 'lg' && 'px-3.5', className)} {...rest}>{busy && <Spinner data-icon="inline-start" />}{children}</Button>;
}

/** Words that show while the form around them waits for its answer. */
export function Busy({ children }) {
  const { busy } = useContext(FormContext);
  return <p role="status" className="col-span-full text-muted-foreground empty:hidden">{busy && children}</p>;
}

/** Something new further down the page. Moves there, so nobody has to look for it. */
export function Arrive({ label, className, children }) {
  const box = useRef(null);
  useEffect(() => { box.current.focus({ preventScroll: true }); box.current.scrollIntoView({ block: 'start' }); }, []);
  return <section ref={box} tabIndex={-1} aria-label={label} className={cn('scroll-mt-4 outline-none', className)}>{children}</section>;
}

/** A button that asks once more before it sends the form around it. */
export function Confirm({ children, ask, detail, yes, name, value, danger = true, variant = danger ? 'destructive' : 'outline', size = 'lg', className }) {
  const { id, form, busy } = useContext(FormContext);
  const [open, setOpen] = useState(false);
  const go = (e) => {
    e.preventDefault();
    setOpen(false);
    form.current.requestSubmit(e.currentTarget);
  };
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger render={<Button type="button" variant={variant} size={size} disabled={busy} className={cn('justify-self-start', className)} />}>{children}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{ask}</AlertDialogTitle>
          {detail && <AlertDialogDescription>{detail}</AlertDialogDescription>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button type="submit" form={id} name={name} value={value} variant={danger ? 'destructive' : 'default'} onClick={go}>{yes}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** The reply keeps up with the steps being ticked off, until someone starts editing it. */
export function ReplyBox({ draft, ...rest }) {
  const [text, setText] = useState(draft);
  const [from, setFrom] = useState(draft);
  if (draft !== from) { setFrom(draft); if (text === from) setText(draft); }
  return <Textarea {...rest} value={text} onChange={(e) => setText(e.target.value)} />;
}

/* ---------- Text to copy ---------- */

export function Code({ text, wrap = false }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* no clipboard: the text can still be selected */ }
  };
  return (
    <div className="code grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start rounded-lg border bg-muted/60">
      <pre tabIndex={0} className={cn('rounded-lg px-3.5 py-2.5 leading-relaxed outline-none focus-visible:ring-3 focus-visible:ring-ring/50', wrap ? 'font-sans whitespace-pre-wrap [overflow-wrap:anywhere]' : 'overflow-x-auto font-mono text-[0.8rem]')}>{text}</pre>
      <Button type="button" variant="ghost" size="sm" className="m-1.5" onClick={copy}>{copied ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}{copied ? 'Copied' : 'Copy'}</Button>
    </div>
  );
}

/* ---------- Opening and closing ---------- */

/** A short line that opens to show more. What is typed inside stays when it closes. */
export function Reveal({ label, open = false, children, className }) {
  return (
    <Collapsible defaultOpen={open} className={cn('min-w-0', className)}>
      <CollapsibleTrigger render={<Button variant="ghost" size="sm" className="group/reveal -ml-2.5 text-primary" />}>
        <ChevronRightIcon data-icon="inline-start" className="transition-transform group-aria-expanded/reveal:rotate-90" />{label}
      </CollapsibleTrigger>
      <CollapsibleContent keepMounted className="pt-2 pb-1 text-foreground"><div className="grid gap-4">{children}</div></CollapsibleContent>
    </Collapsible>
  );
}

/** A list in a card where each line opens. `items`: [{ id, title, about, end, body }] */
export const Lines = ({ items }) => (
  <Accordion multiple className="rounded-xl bg-card shadow-xs ring-1 ring-foreground/10">
    {items.map(({ id, title, about, end, body }) => (
      <AccordionItem key={id} value={id}>
        <AccordionTrigger className="gap-4 font-sans px-5 py-3.5 hover:no-underline data-[panel-open]:pb-2 hover:[&_b]:text-primary">
          <span className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-4 gap-y-2">
            <span className="grid min-w-0 flex-1 basis-52 gap-0.5 [overflow-wrap:anywhere]"><b className="font-medium">{title}</b>{about && <span className="font-normal text-muted-foreground">{about}</span>}</span>
            {end && <span className="flex flex-wrap items-start gap-1.5 font-normal">{end}</span>}
          </span>
        </AccordionTrigger>
        <AccordionContent keepMounted className="h-auto px-5 pb-6 [&_a]:no-underline [&_p:not(:last-child)]:mb-0"><div className="grid max-w-2xl gap-5">{body}</div></AccordionContent>
      </AccordionItem>
    ))}
  </Accordion>
);

/* ---------- Time and status ---------- */

/** Time left, kept up to date while the page is open. `plain` is only the words. */
export function Clock({ due, plain = false }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30_000); return () => clearInterval(t); }, []);
  const left = Date.parse(due) - Date.now();
  const look = left < 0 ? 'text-destructive' : left < 86_400_000 ? 'text-warning' : '';
  if (plain) return <span className={cn('tabular-nums', look)} suppressHydrationWarning>{timeLeft(due)}</span>;
  return <Badge variant="outline" className={cn('h-6 bg-card tabular-nums', look, look && 'border-current/30')} suppressHydrationWarning><ClockIcon aria-hidden="true" data-icon="inline-start" /><span suppressHydrationWarning>{timeLeft(due)}</span></Badge>;
}

/** One requirement as a small status shape. Says what it is on hover and to screen readers. */
export function StatusDot({ status, title, href }) {
  const Icon = STATUS_ICON[status];
  const text = `${title}: ${STATUS[status]}`;
  return (
    <Tooltip>
      <TooltipTrigger render={<Link href={href} aria-label={text} className={cn('rounded-full p-0.5 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50', STATUS_TEXT[status])} />}><Icon className="size-4.5" aria-hidden="true" /></TooltipTrigger>
      <TooltipContent>{text}</TooltipContent>
    </Tooltip>
  );
}

/* ---------- Moving around ---------- */

/** Is this link the page we are on? `exact` is for a link whose address starts all the others. */
export const isHere = (path, { href, exact, also = [] }) => (exact
  ? [href, ...also].some((p) => path === p || (p !== href && path.startsWith(`${p}/`)))
  : path === href || path.startsWith(`${href}/`));

/** Links between the pages of one section. */
export function SubNav({ items, label }) {
  const path = usePathname();
  const bar = useRef(null);
  // On a narrow phone the tabs can slide sideways. Keep the open one in view.
  useEffect(() => { bar.current.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [path]);
  return (
    <nav ref={bar} aria-label={label} className="mb-7 flex max-w-full overflow-x-auto [scrollbar-width:none]">
      <div className="flex gap-0.5 rounded-lg bg-muted p-1">
        {items.map((item) => (
          <Link key={item.href} href={item.href} aria-current={isHere(path, item) ? 'page' : undefined} className="flex h-7.5 items-center gap-1.5 rounded-md px-2 font-medium whitespace-nowrap text-muted-foreground sm:px-3 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current]:bg-card aria-[current]:text-foreground aria-[current]:shadow-sm dark:aria-[current]:bg-input/45">
            {item.text}{item.count > 0 && <Badge variant="destructive" className="h-4.5 px-1.5">{item.count}</Badge>}
          </Link>
        ))}
      </div>
    </nav>
  );
}

export const Print = () => <Button type="button" variant="outline" size="lg" className="print:hidden" onClick={() => window.print()}><PrinterIcon data-icon="inline-start" />Print or save as PDF</Button>;
