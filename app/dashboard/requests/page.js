import Link from 'next/link';
import { ExternalLinkIcon } from 'lucide-react';
import { ActionForm, Clock, Code, Confirm, Reveal, Submit } from '@/components/client';
import { Area, Empty, Field, Head, Id, LinkButton, Pair, Panel, Row, Rows, Section, Select, Tick } from '@/components/kit';
import { Badge } from '@/components/ui/badge';
import { REQUEST_TYPES } from '@/law/requirements.js';
import { CONFIRM_DAYS, heldBack, listRequests, typeOf } from '@/lib/requests.js';
import { requireUser } from '@/lib/session.js';
import { day } from '@/lib/util.js';
import { addRequest, markDeleted } from './actions.js';

export const metadata = { title: 'Requests' };

const List = ({ list, end }) => (
  <Rows>
    {list.map((r) => <Row key={r.id} cite={typeOf(r.type).cite} title={`${typeOf(r.type).staff} request ${r.ref}`} href={`/dashboard/requests/${r.id}`} end={end(r)}>{r.email || r.person || 'Details cleared'}. Received {day(r.created_at)}.</Row>)}
  </Rows>
);

export default async function RequestsPage() {
  const { app, db, org } = await requireUser();
  const [all, held] = await Promise.all([listRequests(db, org.id), heldBack(db, org.id)]);
  const having = (...s) => all.filter((r) => s.includes(r.status));
  const [open, waiting, closed] = [having('open'), having('unverified').filter((r) => !r.purged_at), all.filter((r) => r.closed_at || r.purged_at)];
  return (
    <>
      <Head title="Requests" lead="People asking about their own data." />
      <Section title="To answer">
        {open.length ? <List list={open} end={(r) => <Clock due={r.due_at} />} /> : <Empty>Nothing to answer.</Empty>}
      </Section>

      {waiting.length > 0 && <Section title="Not confirmed yet" lead={`These people have not clicked the link in their email. You can also confirm them yourself. After ${CONFIRM_DAYS} days their details are cleared.`}><List list={waiting} end={(r) => <span className="text-muted-foreground">Since {day(r.created_at)}</span>} /></Section>}

      {held.length > 0 && (
        <Section title="Deletions still to come" lead="Data you kept back after a deletion request, with the date you promised to delete it.">
          <Rows>
            {held.map((s) => (
              <Row key={s.id} cite={day(s.erase_on)} title={s.title} end={<ActionForm action={markDeleted}><Id name="step" value={s.id} /><Confirm danger={false} ask="Is it deleted?" detail={`${s.title}. Run the deletion in your own systems first. Nyasi does not delete it for you.`} yes="Yes, deleted" size="sm">Mark as deleted</Confirm></ActionForm>}>
                <p>{s.reason}. <Link className="link" href={`/dashboard/requests/${s.request_id}`}>Request {s.ref}</Link></p>
                {s.sql && <Reveal label="Query to run"><Code text={s.sql} /></Reveal>}
              </Row>
            ))}
          </Rows>
        </Section>
      )}

      {closed.length > 0 && <Section title="Closed"><List list={closed} end={(r) => <Badge variant="outline">{r.status === 'unverified' ? 'Never confirmed' : `${r.status === 'done' ? 'Completed' : 'Declined'} ${day(r.closed_at)}`}</Badge>} /></Section>}

      <Panel className="mt-10" title="Your public request page" lead="Link to it from your site’s footer and privacy policy.">
        <Code text={`${app.baseUrl}/p/${org.slug}`} />
        <LinkButton external className="justify-self-start" href={`/p/${org.slug}`} target="_blank"><ExternalLinkIcon data-icon="inline-start" />Open it</LinkButton>
      </Panel>

      <Panel className="mt-6" title="Add a request by hand" lead="For requests that reach you by phone, chat or email. The clock starts now.">
        <ActionForm action={addRequest} className="max-w-2xl">
          <Select label="What they asked for" name="type" options={REQUEST_TYPES.map((t) => [t.id, t.staff])} />
          <Pair><Field label="Email" name="email" type="email" /><Field label="Account ID" name="person" maxLength={200} /></Pair>
          <Area label="What they said" name="details" rows={3} maxLength={4000} />
          <Pair className="nominee"><Field label="Nominee’s name" name="nomineeName" /><Field label="Nominee’s contact" name="nomineeContact" /></Pair>
          <Tick name="checked" label="I have checked that this person is who they say they are" />
          <Submit>Add request</Submit>
        </ActionForm>
      </Panel>
    </>
  );
}
