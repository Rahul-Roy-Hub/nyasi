import { notFound } from 'next/navigation';
import { CircleCheckIcon, InfoIcon } from 'lucide-react';
import { ActionForm, Clock, Code, Confirm, Reveal, Submit } from '@/components/client';
import { Area, Field, Grid, Head, Id, Mark, Panel, Section } from '@/components/kit';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { TableBody, TableCell, TableRow } from '@/components/ui/table';
import { BREACH_FIELDS } from '@/law/requirements.js';
import { REPORTS, certinDue, draft, fullDue, getBreach, missing, timeline } from '@/lib/breach.js';
import { settingsOf } from '@/lib/db.js';
import { requireUser } from '@/lib/session.js';
import { dayTime, localInput, plural } from '@/lib/util.js';
import { certin, close, moreTime, save, sent } from '../actions.js';

export const metadata = { title: 'Breach' };

const Step = ({ title, about, end, children }) => (
  <li className="grid gap-2.5 px-5 py-4">
    <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-1.5"><div className="grid min-w-0 flex-1 gap-0.5"><h3 className="font-sans font-medium">{title}</h3><p className="text-muted-foreground">{about}</p></div>{end}</div>
    {children}
  </li>
);

export default async function BreachPage({ params }) {
  const { db, org } = await requireUser();
  const b = await getBreach(db, org.id, (await params).id);
  if (!b) notFound();
  const open = !b.closed_at;
  const { boardUrl } = settingsOf(org);
  const where = {
    board: <>File it on the Board’s website: <a className="link" href={boardUrl} target="_blank" rel="noreferrer">{boardUrl}</a>. Send what you know now. Do not wait for the full picture.</>,
    users: 'Send it to each affected person through their account or the contact details you hold. It must reach them one by one, so a blog post is not enough.',
    full: 'Attach the message you sent to affected people.',
  };
  const finished = REPORTS.every((r) => b[r.column]) && (b.certin_at || b.certin_skip);
  return (
    <>
      <Head title={b.title} lead={`${b.practice ? 'Practice run' : 'Breach'} ${b.ref}. Found out ${dayTime(b.aware_at)}.`}>{b.practice && <Badge variant="secondary" className="h-6">Practice run</Badge>}</Head>
      {b.full_at
        ? <Alert variant="success" role="status"><CircleCheckIcon aria-hidden="true" /><AlertDescription>{open ? 'The full report has been sent.' : `Closed on ${dayTime(b.closed_at)}.`}</AlertDescription></Alert>
        : <Panel><div className="grid gap-1"><p className="figure font-heading text-4xl leading-none font-semibold tracking-tight"><Clock plain due={fullDue(b)} /></p><p className="text-muted-foreground">to send the full report to the Board, by {dayTime(fullDue(b))}</p></div></Panel>}
      {b.practice && open && <Alert variant="info" role="note" className="mt-4"><InfoIcon aria-hidden="true" /><AlertDescription>This is a practice run. Fill in the facts, read each draft and mark it as sent, but do not send anything.</AlertDescription></Alert>}

      <Section title="What to send">
        <Card className="gap-0 py-0 shadow-xs">
          <ol className="steps divide-y">
            <Step title="Report to CERT-In" about={`CERT-In Directions, 28 April 2022. A separate law from the DPDP Act. Due ${dayTime(certinDue(b))}.`} end={b.certin_at ? <Mark status="met">Reported</Mark> : b.certin_skip ? <Mark status="na">Not needed</Mark> : <Clock due={certinDue(b)} />}>
              {b.certin_skip && <p className="text-muted-foreground">{b.certin_skip}</p>}
              {open && !b.certin_at && !b.certin_skip && (
                <>
                  <p>Cyber incidents such as hacking, data leaks and ransomware must reach CERT-In within 6 hours. The form and address are on <a className="link" href="https://www.cert-in.org.in" target="_blank" rel="noreferrer">cert-in.org.in</a>.</p>
                  <ActionForm action={certin}><Id value={b.id} /><Submit variant="outline" size="sm">Mark as reported</Submit></ActionForm>
                  <Reveal label="Not needed here"><ActionForm action={certin} className="max-w-md gap-3"><Id value={b.id} /><Id name="how" value="skip" /><Field label="Why not" name="reason" maxLength={300} placeholder="Paper records left in a cab. No computer system involved." required /><Submit variant="outline" size="sm">Save reason</Submit></ActionForm></Reveal>
                </>
              )}
            </Step>
            {REPORTS.map((r) => {
              const gaps = missing(b, r.id);
              const done = b[r.column];
              return (
                <Step key={r.id} title={r.title} about={`${r.cite}. ${r.id === 'full' ? 'Within 72 hours.' : 'Without delay.'}`} end={done ? <Mark status="met">Sent {dayTime(done)}</Mark> : gaps.length ? <Mark status="partial">{plural(gaps.length, 'gap')} to fill</Mark> : <Badge variant="secondary" className="h-6">Ready to send</Badge>}>
                  {!done && <p>{where[r.id]}</p>}
                  <Reveal label={done ? 'See the text' : 'See the draft'}><Code wrap text={draft(org, b, r.id)} /></Reveal>
                  {open && !done && <ActionForm action={sent}><Id value={b.id} /><Id name="report" value={r.id} /><Confirm danger={false} ask="Has it been sent?" detail={b.practice ? 'This is a practice run, so marking it is enough.' : 'The time is recorded in the timeline.'} yes="Yes, it was sent" size="sm">Mark as sent</Confirm></ActionForm>}
                </Step>
              );
            })}
          </ol>
        </Card>
        {open && finished && <ActionForm action={close} className="mt-4"><Id value={b.id} /><Submit>Close {b.practice ? 'practice run' : 'breach'}</Submit></ActionForm>}
      </Section>

      {open && (
        <Panel className="mt-10" title="The facts" lead="Fill in what you know. Each answer goes into every draft that needs it.">
          <ActionForm action={save} className="max-w-2xl">
            <Id value={b.id} />
            <Field label="Number of people affected" name="people" inputMode="numeric" defaultValue={b.people ?? ''} hint="Your best count so far" className="max-w-xs" />
            {BREACH_FIELDS.map((f) => <Area key={f.id} label={f.label} name={f.id} rows={2} defaultValue={b.fields[f.id] || ''} hint={`${f.hint}${/[.?]$/.test(f.hint) ? '' : '.'} ${f.cite}`} maxLength={5000} />)}
            <Submit>Save facts</Submit>
          </ActionForm>
        </Panel>
      )}

      {open && !b.full_at && (
        <Reveal label="The Board gave us more time" className="mt-4">
          <Panel><ActionForm action={moreTime} className="max-w-md"><Id value={b.id} /><Field label="New time limit (India time)" name="until" type="datetime-local" defaultValue={localInput(fullDue(b))} hint="Only if you asked in writing and the Board agreed. Rule 7(2)(b)" required /><Submit variant="outline">Save new limit</Submit></ActionForm></Panel>
        </Reveal>
      )}

      <Section title="Timeline">
        <Grid head={['When', 'What', 'Who']}><TableBody>{(await timeline(db, b.id)).map((e) => <TableRow key={e.id}><TableCell className="text-muted-foreground">{dayTime(e.at)}</TableCell><TableCell className="whitespace-normal">{e.entry}</TableCell><TableCell className="text-muted-foreground">{e.actor}</TableCell></TableRow>)}</TableBody></Grid>
      </Section>
    </>
  );
}
