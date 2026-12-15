// The kit's own building blocks, made from the shadcn/ui components in components/ui.
// These render on the server.

import { useId } from 'react';
import Link from 'next/link';
import { cn } from 'cn';
import { CircleCheckIcon, CircleDashedIcon, ContrastIcon, InboxIcon, MinusIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Empty as EmptyBox, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia } from '@/components/ui/empty';
import { Field as FieldBox, FieldContent, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Table, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';

export const STATUS = { met: 'In place', partial: 'Partly done', gap: 'Missing', na: 'Does not apply' };

// Each status has its own shape as well as its own colour.
export const STATUS_ICON = { met: CircleCheckIcon, partial: ContrastIcon, gap: CircleDashedIcon, na: MinusIcon };
export const STATUS_TEXT = { met: 'text-success', partial: 'text-warning', gap: 'text-destructive', na: 'text-muted-foreground' };
const STATUS_BADGE = {
  met: 'border-success/25 bg-success-soft text-success', partial: 'border-warning/25 bg-warning-soft text-warning',
  gap: 'border-destructive/25 bg-destructive/8 text-destructive', na: 'text-muted-foreground',
};

export function Mark({ status, children }) {
  const Icon = STATUS_ICON[status];
  return <Badge variant="outline" className={cn('h-auto min-h-6 text-left whitespace-normal', STATUS_BADGE[status])}><Icon aria-hidden="true" data-icon="inline-start" />{children || STATUS[status]}</Badge>;
}

/* ---------- Form fields ---------- */

function Labelled({ label, hint, className, children }) {
  const id = useId();
  return (
    <FieldBox className={className}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children({ id, 'aria-describedby': hint ? `${id}-hint` : undefined })}
      {hint && <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>}
    </FieldBox>
  );
}
export const Field = ({ label, hint, className, ...input }) => <Labelled {...{ label, hint, className }}>{(a) => <Input className="h-9 bg-background dark:bg-background" {...a} {...input} />}</Labelled>;
export const Area = ({ label, hint, className, ...input }) => <Labelled {...{ label, hint, className }}>{(a) => <Textarea className="bg-background dark:bg-background" {...a} {...input} />}</Labelled>;
export const Select = ({ label, hint, className, options, ...input }) => (
  <Labelled {...{ label, hint, className }}>
    {(a) => <NativeSelect className="w-full *:[select]:h-9 *:[select]:bg-background dark:*:[select]:bg-background" {...a} {...input}>{options.map(([value, text]) => <NativeSelectOption key={value} value={value}>{text}</NativeSelectOption>)}</NativeSelect>}
  </Labelled>
);
export function Tick({ label, hint, className, ...input }) {
  const id = useId();
  return (
    <FieldBox orientation="horizontal" className={cn('items-start', className)}>
      <Checkbox id={id} aria-describedby={hint ? `${id}-hint` : undefined} className="mt-0.5 bg-background dark:bg-background" {...input} />
      <FieldContent>
        <FieldLabel htmlFor={id} className="font-normal">{label}</FieldLabel>
        {hint && <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>}
      </FieldContent>
    </FieldBox>
  );
}
export const Id = ({ value, name = 'id' }) => <input type="hidden" name={name} value={value} />;
/** Two fields side by side when there is room. */
export const Pair = ({ className, children }) => <div className={cn('grid items-start gap-5 sm:grid-cols-2', className)}>{children}</div>;

/* ---------- Page structure ---------- */

export const Head = ({ title, lead, children }) => (
  <header className="mb-7 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
    <div className="grid gap-1">
      <h1 className="text-2xl leading-tight font-semibold tracking-tight [overflow-wrap:anywhere]">{title}</h1>
      {lead && <div className="max-w-2xl text-muted-foreground">{lead}</div>}
    </div>
    {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
  </header>
);

export const Section = ({ title, lead, action, className, children }) => (
  <section className={cn('mt-10 first:mt-0 [header+&]:mt-0 [nav+&]:mt-0', className)}>
    <div className="mb-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <div className="grid gap-0.5">
        <h2 className="text-lg leading-snug font-semibold">{title}</h2>
        {lead && <p className="max-w-2xl text-muted-foreground">{lead}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>
);

/** A card with a heading, for a form or a short explanation. */
export const Panel = ({ title, lead, className, children }) => (
  <Card className={cn('[--card-spacing:--spacing(5)]', className)}>
    {title && <CardHeader><CardTitle><h2 className="text-lg font-semibold">{title}</h2></CardTitle>{lead && <CardDescription className="max-w-2xl">{lead}</CardDescription>}</CardHeader>}
    <CardContent className="grid gap-5">{children}</CardContent>
  </Card>
);

export const Empty = ({ icon: Icon = InboxIcon, action, children }) => (
  <EmptyBox className="border bg-card py-8">
    <EmptyHeader>
      <EmptyMedia variant="icon"><Icon aria-hidden="true" /></EmptyMedia>
      <EmptyDescription>{children}</EmptyDescription>
    </EmptyHeader>
    {action && <EmptyContent>{action}</EmptyContent>}
  </EmptyBox>
);

/** A link that looks like a button. `external` is for downloads, email links and other sites. */
export function LinkButton({ variant = 'outline', size = 'lg', external = false, className, ...rest }) {
  const A = external ? 'a' : Link;
  return <A className={cn(buttonVariants({ variant, size }), size === 'lg' && 'px-3.5', className)} {...rest} />;
}

/* ---------- Lists ---------- */

export const Rows = ({ className, children }) => <div className="@container"><ul className={cn('ruled divide-y overflow-hidden rounded-xl bg-card shadow-xs ring-1 ring-foreground/10', className)}>{children}</ul></div>;

/** One line of a ruled list. With `href` the whole row can be clicked. */
export const Row = ({ id, cite, citeProps, title, href, end, children }) => (
  <li id={id} className={cn('relative grid scroll-mt-20 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 px-4 py-3.5 target:bg-accent @xl:grid-cols-[8.5rem_minmax(0,1fr)_auto] @xl:gap-x-8 @xl:pr-5', href && 'transition-colors hover:bg-muted/50')}>
    <span className="col-span-full text-xs leading-5 text-muted-foreground @xl:col-span-1" {...citeProps}>{cite}</span>
    <div className="grid min-w-0 gap-1 [overflow-wrap:anywhere] text-muted-foreground">
      <h3 className="font-sans leading-5 font-medium text-foreground">
        {href ? <Link href={href} className="rounded-sm outline-none after:absolute after:inset-0 hover:text-primary focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset">{title}</Link> : title}
      </h3>
      {children}
    </div>
    {end && <div className="col-start-2 text-right whitespace-nowrap @xl:col-start-3">{end}</div>}
  </li>
);

/** Names on the left, values on the right. */
export const Facts = ({ items }) => (
  <dl className="grid gap-x-8 gap-y-1 sm:grid-cols-[max-content_minmax(0,1fr)] sm:gap-y-2.5">
    {items.filter(([, value]) => value).map(([name, value]) => [
      <dt key={name} className="text-muted-foreground">{name}</dt>,
      <dd key={`${name}-value`} className="mb-2 [overflow-wrap:anywhere] sm:mb-0">{value}</dd>,
    ])}
  </dl>
);

/** A table in a card. `head` lists the column names; use [name, 'right'] to align one right. */
export const Grid = ({ head, children }) => (
  <div className="overflow-hidden rounded-xl bg-card shadow-xs ring-1 ring-foreground/10 [&_td]:px-4 [&_td]:py-2.5 [&_td]:align-top [&_th]:px-4">
    <Table>
      {head && <TableHeader className="bg-muted/60"><TableRow>{head.map((h, i) => (Array.isArray(h) ? <TableHead key={h[0]} className="text-right">{h[0]}</TableHead> : <TableHead key={h || i}>{h || <span className="sr-only">Actions</span>}</TableHead>))}</TableRow></TableHeader>}
      {children}
    </Table>
  </div>
);

/** Where this copy's code can be read. The licence asks for it: if you change Nyasi and others use your copy, put the address of your own code here. */
export const SOURCE = 'https://github.com/Rahul-Roy-Hub/nyasi';
/** GitHub's own mark, for links that lead there. The icon set has no company logos. */
export const GitHubMark = ({ className, ...rest }) => (
  <svg viewBox="0 0 16 16" fill="currentColor" className={cn('size-4 shrink-0', className)} aria-hidden="true" {...rest}>
    <path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z" />
  </svg>
);
export const SourceLink = ({ children = 'Source code' }) => <a className="link inline-flex items-center gap-1.5 whitespace-nowrap" href={SOURCE} target="_blank" rel="noreferrer"><GitHubMark />{children}</a>;

/** The picture that shows when someone shares a link to Nyasi. */
export const SHARE = { url: '/share.png', width: 1200, height: 630, alt: 'Nyasi. Is your website ready for India’s data protection law?' };

/** न, the first letter of न्यासी (trustee), drawn as a key: the thing a trustee holds.
    The same shape is in app/icon.svg and docs/brand. */
export const Logo = ({ className }) => (
  <svg viewBox="0 0 64 64" className={cn('size-7 shrink-0', className)} aria-hidden="true">
    <rect width="64" height="64" rx="15" className="fill-logo" />
    <path className="fill-white" d="M14 12h36a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2v30a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V40h-9v-8h9V20H14a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2z" />
    <path className="fill-logo-key" fillRule="evenodd" d="M22 26a10 10 0 1 1 0 20a10 10 0 0 1 0-20zm0 5.75a4.25 4.25 0 1 0 0 8.5a4.25 4.25 0 0 0 0-8.5z" />
  </svg>
);
