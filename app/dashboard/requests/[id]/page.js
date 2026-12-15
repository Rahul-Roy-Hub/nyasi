import { notFound } from 'next/navigation';
import { InfoIcon, TriangleAlertIcon } from 'lucide-react';
import { ActionForm, Clock, Code, Confirm, ReplyBox, Reveal, Submit } from '@/components/client';
import { Facts, Field, Head, Id, Mark, Pair, Panel, Section } from '@/components/kit';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { Field as FieldBox, FieldDescription, FieldLabel } from '@/components/ui/field';
import { draftReply, getRequest, typeOf } from '@/lib/requests.js';
import { requireUser } from '@/lib/session.js';
import { day, dayTime, isoDay } from '@/lib/util.js';
import { answerRequest, confirmPerson, scheduleAll, updateStep } from '../actions.js';

export const metadata = { title: 'Request' };

const StepButton = ({ r, s, status, children, ...button }) => (
  <ActionForm action={updateStep}><Id value={r.id} /><Id name="step" value={s.id} /><Id name="status" value={status} /><Submit size="sm" {...button}>{children}</Submit></ActionForm>
);

function Step({ r, s, open, n }) {
  return (
    <li className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3.5 px-5 py-4">
      <span className="mt-px grid size-5.5 place-items-center rounded-full bg-muted text-xs font-medium text-muted-foreground tabular-nums" aria-hidden="true">{n}</span>
      <div className="grid gap-2">
        <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-1.5">
          <div className="grid min-w-0 flex-1 gap-0.5"><h3 className="font-sans font-medium">{s.title}</h3>{s.hint && <p className="text-muted-foreground">{s.hint}</p>}</div>
          {s.status === 'done' && <Mark status="met">Done</Mark>}
          {s.status === 'kept' && <Mark status="partial">{s.erased_at ? `Deleted ${day(s.erased_at)}` : `Delete on ${day(s.erase_on)}`}</Mark>}
        </div>
        {s.status === 'kept' && <p className="text-muted-foreground">{s.reason}</p>}
        {s.sql && (s.status === 'todo' && r.type !== 'erasure' ? <Code text={s.sql} /> : <Reveal label="Query"><Code text={s.sql} /></Reveal>)}
        {open && (s.status === 'todo' ? (
          r.type === 'erasure' ? (
            <Reveal label="Settle this one by itself">
              <ActionForm action={updateStep} className="max-w-2xl">
                <Id value={r.id} /><Id name="step" value={s.id} /><Id name="status" value="kept" />
                <Pair>
                  <Field label="Delete on" name="until" type="date" defaultValue={s.erase_on ? isoDay(s.erase_on) : ''} required />
                  <Field label="Why it is kept until then" name="reason" defaultValue={s.reason || ''} maxLength={300} required />
                </Pair>
                <Submit variant="outline" size="sm">Schedule deletion</Submit>
              </ActionForm>
              <StepButton r={r} s={s} status="done" variant="ghost" className="-ml-2.5 text-muted-foreground">Nothing to keep. It is deleted already.</StepButton>
            </Reveal>
          ) : <StepButton r={r} s={s} status="done" variant="outline">Mark as done</StepButton>
        ) : <StepButton r={r} s={s} status="todo" variant="ghost" className="-ml-2.5 text-muted-foreground">Undo</StepButton>)}
      </div>
    </li>
  );
}

export default async function RequestPage({ params }) {
  const { app, db, org } = await requireUser();
  const r = await getRequest(db, org.id, (await params).id);
  if (!r) notFound();
  const type = typeOf(r.type);
  const open = r.status === 'open';
  const left = r.steps.filter((s) => s.status === 'todo').length;
  const lapsed = r.status === 'unverified' && r.purged_at;
  const closed = r.status === 'done' || r.status === 'declined' || lapsed;
  return (
    <>
      <Head title={`${type.staff} request ${r.ref}`} lead={lapsed ? `Never confirmed, so its details were cleared on ${day(r.purged_at)}` : closed ? `${r.status === 'done' ? 'Completed' : 'Declined'} on ${day(r.closed_at)}` : `Reply by ${day(r.due_at)}`}>{!closed && <Clock due={r.due_at} />}</Head>
      <Panel>
        <Facts items={[
          ['Asked for', `${type.label} (${type.cite})`], ['Email', r.email], ['Account ID', r.person], ['What they said', r.details],
          ['Nominee', r.nominee && [r.nominee.name, r.nominee.relation, r.nominee.contact].filter(Boolean).join(', ')],
          ['Received', dayTime(r.created_at)],
          ['Identity confirmed', r.verified_at && `${dayTime(r.verified_at)}, ${r.verified_by === 'Email link' ? 'by the link in their email' : `by ${r.verified_by}`}`],
        ]} />
      </Panel>

      {r.status === 'unverified' && !lapsed && (
        <Alert variant="warning" role="note" className="mt-4 px-4 py-3">
          <TriangleAlertIcon aria-hidden="true" /><AlertTitle>We do not know who this is yet</AlertTitle>
          <AlertDescription className="grid gap-3">
            <p className="max-w-2xl">They have been sent a link to confirm the request. Do not send or change anything before then. If you have checked their identity another way, confirm it here.</p>
            <ActionForm action={confirmPerson}><Id value={r.id} /><Confirm danger={false} ask="Have you checked who this is?" detail="Your name is recorded as the person who checked." yes="Yes, confirm">Confirm identity myself</Confirm></ActionForm>
          </AlertDescription>
        </Alert>
      )}
      {open && r.type !== 'grievance' && r.type !== 'nomination' && <p className="mt-3 flex gap-2 text-muted-foreground"><InfoIcon className="mt-1 size-3.5 shrink-0" aria-hidden="true" />An email link proves the person controls that address. Make sure it is the address on the account before you act.</p>}

      {!lapsed && (!closed || r.steps.length > 0) && (
        <Section title="Steps">
          {open && r.type === 'erasure' && left > 0 && (
            <Alert variant="info" role="note" className="mb-4 px-4 py-3.5">
              <AlertDescription className="grid gap-3">
                <p className="max-w-2xl">Stop using this person’s data today. The law asks you to keep the data and its logs for one year after you last used them, even when someone closes their account, and then delete them (Rule 8(3)).</p>
                <ActionForm action={scheduleAll}><Id value={r.id} /><Submit>Schedule {left === 1 ? 'the last deletion' : `all ${left} deletions`}</Submit></ActionForm>
                <p className="text-muted-foreground">Each one uses the retention period from your data map, or one year. You can still change any of them.</p>
              </AlertDescription>
            </Alert>
          )}
          <Card className="gap-0 py-0 shadow-xs"><ol className="steps divide-y">{r.steps.map((s, i) => <Step key={s.id} r={r} s={s} open={open} n={i + 1} />)}</ol></Card>
        </Section>
      )}

      {closed ? r.reply && <Section title="Reply"><Code wrap text={r.reply} /></Section> : (
        <Panel className="mt-10" title="Reply">
          <ActionForm action={answerRequest}>
            <Id value={r.id} />
            <FieldBox>
              <FieldLabel htmlFor="reply">{r.email ? `To ${r.email}` : 'What to tell them'}</FieldLabel>
              <ReplyBox id="reply" aria-describedby="reply-hint" name="reply" rows={18} className="bg-background dark:bg-background leading-relaxed" draft={await draftReply(db, org, r)} disabled={!open} />
              <FieldDescription id="reply-hint">{r.email ? (app.smtpUrl ? 'Sent by email when you close the request.' : 'No mail server is connected, so this goes to your outbox for you to send.') : 'There is no email address, so pass this on in your own app or by phone.'}</FieldDescription>
            </FieldBox>
            <div className="flex flex-wrap gap-2">
              <Submit name="outcome" value="done" disabled={!open}>{r.email && app.smtpUrl ? 'Send and close' : 'Close request'}</Submit>
              {open && <Confirm name="outcome" value="declined" ask="Decline this request?" detail="The reply must say why. It goes out as it is written now." yes="Yes, decline">Decline</Confirm>}
            </div>
          </ActionForm>
        </Panel>
      )}
    </>
  );
}
