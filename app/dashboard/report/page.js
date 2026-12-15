import Link from 'next/link';
import { ArrowRightIcon } from 'lucide-react';
import { ActionForm, Confirm, Reveal, Submit } from '@/components/client';
import { Area, Field, Grid, Head, Id, Mark, Pair, Panel, Row, Rows, STATUS, Section, Select } from '@/components/kit';
import { TableBody, TableCell, TableRow } from '@/components/ui/table';
import { REQUIREMENTS } from '@/law/requirements.js';
import { evaluate, linkFor, listReports } from '@/lib/readiness.js';
import { requireUser } from '@/lib/session.js';
import { day, now } from '@/lib/util.js';
import { declare, share, switchOff } from './actions.js';

export const metadata = { title: 'Readiness report' };

export default async function ReportPage() {
  const { app, db, org } = await requireUser();
  const [{ groups, totals }, links, given] = await Promise.all([
    evaluate(db, app.masterKey, org), listReports(db, org.id), db.all('select * from nyasi.declarations where org_id = ?', org.id),
  ]);
  const answers = new Map(given.map((d) => [d.requirement, d]));
  const asks = new Map(REQUIREMENTS.map((r) => [r.id, r.ask]));
  const state = (r) => (r.revoked_at ? 'Switched off' : r.expires_at < now() ? 'Expired' : `Works until ${day(r.expires_at)}`);
  return (
    <>
      <Head title="Readiness report" lead={`${totals.met} of ${totals.total} requirements are in place. Nyasi checked ${totals.checked} of those itself.`} />

      <Panel title="Share it" lead="Makes a private link with a copy of the report as it stands now. It shows gaps as well as what is done, because buyers trust that more.">
        <ActionForm action={share} className="max-w-2xl">
          <Pair><Field label="Who is it for?" name="label" maxLength={100} placeholder="Acme procurement" /><Select label="Link works for" name="days" defaultValue="30" options={[['7', '7 days'], ['30', '30 days'], ['90', '90 days']]} /></Pair>
          <Submit>Create link</Submit>
        </ActionForm>
      </Panel>
      {links.length > 0 && (
        <div className="mt-4">
          <Grid head={['For', 'Created', ['Views', 'right'], 'Link', '']}>
            <TableBody>
              {links.map((r) => {
                const off = r.revoked_at || r.expires_at < now();
                return (
                  <TableRow key={r.id} className={off ? 'text-muted-foreground' : undefined}><TableCell className={off ? 'line-through' : 'font-medium'}>{r.label}</TableCell><TableCell>{day(r.created_at)}</TableCell><TableCell className="text-right tabular-nums">{r.views}</TableCell><TableCell>{state(r)}</TableCell>
                    <TableCell className="text-right">{!off && <ActionForm action={switchOff} className="justify-items-end"><Id value={r.id} /><Confirm ask={`Switch off the link for ${r.label}?`} detail="Anyone who opens it will see “Page not found”. You can make a new link at any time." yes="Switch off" size="sm">Switch off</Confirm></ActionForm>}</TableCell></TableRow>
                );
              })}
            </TableBody>
          </Grid>
        </div>
      )}

      {groups.map((g) => (
        <Section key={g.id} title={g.title}>
          <Rows>
            {g.results.map((r) => {
              const d = answers.get(r.id);
              return (
                <Row key={r.id} id={r.id} cite={r.cite} title={r.title} end={<Mark status={r.status} />}>
                  <p>{r.why}</p>
                  <p className="text-foreground">{r.note}{d && r.status !== 'na' && <span className="text-muted-foreground"> Stated by {d.by_name}, {day(d.at)}.</span>}</p>
                  {r.how === 'declared' && r.status !== 'na' ? (
                    <Reveal label={d ? 'Change the answer' : 'Answer this'}>
                      <ActionForm action={declare} className="max-w-xl">
                        <Id value={r.id} />
                        <Select label="Where do you stand?" name="status" defaultValue={d?.status || 'gap'} options={['met', 'partial', 'gap'].map((s) => [s, STATUS[s]])} className="max-w-xs" />
                        <Area label={asks.get(r.id)} name="note" rows={3} defaultValue={d?.note || ''} maxLength={1000} hint="This note appears in the report. Leave out passwords, server addresses and names of individuals." />
                        <Submit>Save answer</Submit>
                      </ActionForm>
                    </Reveal>
                  ) : r.how === 'auto' && ['gap', 'partial'].includes(r.status) && <p><Link className="inline-flex items-center gap-1 rounded-sm font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50" href={linkFor(r)}>Fix this<ArrowRightIcon className="size-3.5" aria-hidden="true" /></Link></p>}
                </Row>
              );
            })}
          </Rows>
        </Section>
      ))}
    </>
  );
}
