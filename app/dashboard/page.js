import { ActionForm, Clock, StatusDot, Submit } from '@/components/client';
import { Field, Head, LinkButton, Mark, Panel, Row, Rows, STATUS, STATUS_ICON, STATUS_TEXT, Section } from '@/components/kit';
import { DEADLINE } from '@/law/requirements.js';
import { fullDue, listBreaches } from '@/lib/breach.js';
import { settingsOf } from '@/lib/db.js';
import { stuck } from '@/lib/mail.js';
import { evaluate, linkFor, nextSteps } from '@/lib/readiness.js';
import { heldBack, listRequests, typeOf } from '@/lib/requests.js';
import { requireUser } from '@/lib/session.js';
import { DAY, day, plural } from '@/lib/util.js';
import { LOOKS, ownCheck } from '@/lib/website.js';
import { checkSite } from './website/actions.js';

export const metadata = { title: 'Overview' };
const FILL = { met: 'bg-success', partial: 'bg-warning', gap: 'bg-destructive/35', na: 'bg-muted-foreground/25' };

export default async function OverviewPage() {
  const { app, db, org } = await requireUser();
  const [readiness, allBreaches, allRequests, held, mail] = await Promise.all([
    evaluate(db, app.masterKey, org), listBreaches(db, org.id), listRequests(db, org.id), heldBack(db, org.id), stuck(app, org.id),
  ]);
  const { totals, groups, days } = readiness;
  const todo = nextSteps(readiness);
  const breaches = allBreaches.filter((b) => !b.closed_at);
  const open = allRequests.filter((r) => r.status === 'open');
  const deletions = held.filter((s) => Date.parse(s.erase_on) < Date.now() + 14 * DAY);
  const byStatus = Map.groupBy(groups.flatMap((g) => g.results), (r) => r.status);
  const s = settingsOf(org);
  const site = ownCheck(s);
  const siteGaps = site?.results.filter((r) => r.status === 'gap') || [];
  const isNew = !site && groups.flatMap((g) => g.results).find((r) => r.id === 'map.inventory').status === 'gap';
  const order = ['met', 'partial', 'gap', 'na'].filter((s) => byStatus.has(s));

  return (
    <>
      <Head title="Overview" lead="Where your company stands on the DPDP Act." />
      {isNew && (
        <Panel className="mb-4" title="Start with your website" lead="Nyasi reads a few public pages and shows what is missing. It takes up to half a minute.">
          <ActionForm action={checkSite} className="max-w-2xl items-end sm:grid-cols-[minmax(0,1fr)_max-content] sm:gap-3">
            <Field label="Website address" name="url" inputMode="url" autoComplete="url" placeholder="https://example.com" defaultValue={s.site} maxLength={2000} required />
            <Submit>Check my website</Submit>
          </ActionForm>
        </Panel>
      )}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Panel>
          <div className="grid gap-0.5"><p className="figure font-heading text-4xl leading-none font-semibold tracking-tight">{totals.met} of {totals.total}</p><p className="text-muted-foreground">requirements in place</p></div>
          <div className="grid gap-3">
            <div className="flex gap-0.5" aria-hidden="true">{order.flatMap((s) => byStatus.get(s).map((r) => <span key={r.id} className={`h-3 flex-1 first:rounded-l-full last:rounded-r-full ${FILL[s]}`} />))}</div>
            <ul className="flex flex-wrap gap-x-5 gap-y-1">
              {order.map((s) => { const Icon = STATUS_ICON[s]; return <li key={s} className="flex items-center gap-1.5"><Icon className={`size-4 ${STATUS_TEXT[s]}`} aria-hidden="true" /><span className="text-muted-foreground">{STATUS[s]}</span> <b className="font-medium tabular-nums">{byStatus.get(s).length}</b></li>; })}
            </ul>
          </div>
        </Panel>
        <Panel>
          <div className="grid gap-0.5"><p className="font-heading text-4xl leading-none font-semibold tracking-tight">{days > 0 ? plural(days, 'day') : 'In force'}</p><p className="text-muted-foreground">{days > 0 ? `until most of the Act applies, on ${day(DEADLINE)}` : `Most of the Act has applied since ${day(DEADLINE)}`}</p></div>
          <LinkButton href="/dashboard/report" className="self-end justify-self-start">See every requirement</LinkButton>
        </Panel>
      </div>

      {breaches.length + open.length + deletions.length + mail > 0 && (
        <Section title="Waiting on you">
          <Rows>
            {breaches.map((b) => <Row key={b.id} cite={b.practice ? 'Practice breach' : 'Breach'} title={b.title} href={`/dashboard/breaches/${b.id}`} end={!b.full_at && <Clock due={fullDue(b)} />}>{b.full_at ? 'Reports sent. Close it when you are done.' : 'Full report to the Board'}</Row>)}
            {open.map((r) => <Row key={r.id} cite={typeOf(r.type).cite} title={`${typeOf(r.type).staff} request ${r.ref}`} href={`/dashboard/requests/${r.id}`} end={<Clock due={r.due_at} />}>{r.email || r.person}</Row>)}
            {mail > 0 && <Row cite="Outbox" title={`${plural(mail, 'email')} to send`} href="/dashboard/settings/outbox">{app.smtpUrl ? 'Sending failed. The outbox shows why.' : 'No mail server is connected, so these go out by hand.'}</Row>}
            {deletions.map((s) => <Row key={s.id} cite="Act s.8(7)" title={s.title} href="/dashboard/requests" end={<Clock due={s.erase_on} />}>Held back for request {s.ref}. Delete on {day(s.erase_on)}.</Row>)}
          </Rows>
        </Section>
      )}

      {site && (
        <Section title="Your website">
          <Rows>
            <Row cite={`Checked ${day(site.at)}`} title={site.host} href="/dashboard/website" end={<Mark status={siteGaps.length ? 'gap' : site.count('partial') ? 'partial' : 'met'}>{siteGaps.length ? `${siteGaps.length} to fix` : site.count('partial') ? `${site.count('partial')} to look at` : 'Nothing to fix'}</Mark>}>
              {siteGaps.length > 0 && <ul className="grid list-disc gap-0.5 pl-4">{siteGaps.map((r) => <li key={r.id}>{LOOKS.find((l) => l.id === r.id).title}</li>)}</ul>}
              <p>{[['met', 'fine'], ['partial', 'to look at'], ['unsure', 'could not be checked']].filter(([x]) => site.count(x)).map(([x, words]) => `${site.count(x)} ${words}`).join(', ')}. Check again after you change your site.</p>
            </Row>
          </Rows>
        </Section>
      )}

      {todo.length > 0 && (
        <Section title="Do these next">
          <Rows>{todo.map((r) => <Row key={r.id} cite={r.cite} title={r.title} href={linkFor(r)} end={<Mark status={r.status} />}>{r.note}</Row>)}</Rows>
        </Section>
      )}

      <Section title="Where you stand">
        <Panel>
          <ul className="grid gap-3.5 sm:gap-3">
            {groups.map((g) => {
              const apply = g.results.filter((r) => r.status !== 'na');
              return (
                <li key={g.id} className="grid grid-cols-[minmax(0,1fr)_max-content] items-center gap-x-6 gap-y-1 sm:grid-cols-[11rem_minmax(0,1fr)_max-content]">
                  <span className="font-medium">{g.title}</span>
                  <span className="text-right text-muted-foreground tabular-nums sm:order-last">{apply.length ? `${apply.filter((r) => r.status === 'met').length} of ${apply.length}` : 'Does not apply'}</span>
                  <span className="col-span-full -ml-0.5 flex flex-wrap gap-0.5 sm:col-span-1">{g.results.map((r) => <StatusDot key={r.id} status={r.status} title={r.title} href={`/dashboard/report#${r.id}`} />)}</span>
                </li>
              );
            })}
          </ul>
        </Panel>
      </Section>
    </>
  );
}
