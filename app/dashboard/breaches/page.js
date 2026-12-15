import { ShieldAlertIcon } from 'lucide-react';
import { ActionForm, Clock, Submit } from '@/components/client';
import { Empty, Field, Head, Panel, Row, Rows, Tick } from '@/components/kit';
import { Badge } from '@/components/ui/badge';
import { fullDue, listBreaches } from '@/lib/breach.js';
import { requireUser } from '@/lib/session.js';
import { day, localInput, now } from '@/lib/util.js';
import { start } from './actions.js';

export const metadata = { title: 'Breaches' };

export default async function BreachesPage() {
  const { db, org } = await requireUser();
  const list = await listBreaches(db, org.id);
  return (
    <>
      <Head title="Breaches" lead="Any leak, loss or misuse of personal data. There is no minimum size, so one person is enough." />
      {list.length ? (
        <Rows>
          {list.map((b) => (
            <Row key={b.id} cite={`${b.practice ? 'Practice' : 'Breach'} ${b.ref}`} title={b.title} href={`/dashboard/breaches/${b.id}`} end={b.closed_at ? <Badge variant="outline">Closed {day(b.closed_at)}</Badge> : b.full_at ? <Badge variant="secondary">Reports sent</Badge> : <Clock due={fullDue(b)} />}>Found {day(b.aware_at)}</Row>
          ))}
        </Rows>
      ) : <Empty icon={ShieldAlertIcon}>No breaches recorded. Run a practice one so your team knows the steps.</Empty>}

      <Panel className="mt-10" title="Record a breach">
        <ActionForm action={start} className="max-w-2xl">
          <Field label="What happened, in a few words" name="title" maxLength={150} placeholder="Order export shared with the wrong partner" required />
          <Field label="When you found out (India time)" name="aware" type="datetime-local" defaultValue={localInput(now())} hint="The 72 hours start here, not when the breach began." className="max-w-xs" required />
          <Tick name="practice" defaultChecked={list.length === 0} label="This is a practice run" hint="Drafts are marked “do not send”." />
          <Submit>Start</Submit>
        </ActionForm>
      </Panel>
    </>
  );
}
