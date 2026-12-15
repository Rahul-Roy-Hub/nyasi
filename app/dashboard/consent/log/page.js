import Link from 'next/link';
import { CircleAlertIcon, CircleCheckIcon, DownloadIcon, MinusIcon, ScrollTextIcon, ShieldCheckIcon } from 'lucide-react';
import { ActionForm, Submit } from '@/components/client';
import { Empty, Field, Grid, LinkButton } from '@/components/kit';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { TableBody, TableCell, TableRow } from '@/components/ui/table';
import { currentNotice, verifyLog } from '@/lib/consent.js';
import { whole } from '@/lib/db.js';
import { requireUser } from '@/lib/session.js';
import { dayTime, plural } from '@/lib/util.js';
import { findPerson } from '../actions.js';

export const metadata = { title: 'Consent log' };
const HOW = { notice: 'On the notice', preferences: 'Changed later', 'sign-in': 'Carried over at sign-in' };

export default async function LogPage({ searchParams }) {
  const { app, db, org } = await requireUser();
  // A person is looked up by one of their entry numbers, which keeps user IDs out of web addresses.
  const entry = whole((await searchParams).entry);
  const person = entry ? (await db.get('select person from nyasi.consent_log where org_id = ? and seq = ?', org.id, entry))?.person : null;
  const check = await verifyLog(db, app.masterKey, org.id);
  const rows = person
    ? await db.all('select * from nyasi.consent_log where org_id = ? and person = ? order by seq desc limit 200', org.id, person)
    : await db.all('select * from nyasi.consent_log where org_id = ? order by seq desc limit 100', org.id);
  const titles = new Map((await currentNotice(db, org.id))?.content.purposes.map((p) => [p.key, p.words.en.title]));
  return (
    <div className="grid gap-6">
      {check.entries > 0 && (check.ok
        ? <Alert variant="success" role="status"><ShieldCheckIcon aria-hidden="true" /><AlertDescription>Checked just now: {plural(check.entries, 'entry', 'entries')}, none changed or missing.</AlertDescription></Alert>
        : <Alert variant="destructive"><CircleAlertIcon aria-hidden="true" /><AlertDescription>This log does not check out. {check.problem}. Keep a copy of the database before you do anything else.</AlertDescription></Alert>)}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <ActionForm action={findPerson} className="w-full max-w-md grid-cols-[minmax(0,1fr)_max-content] items-end gap-x-2 gap-y-3">
          <Field label="Find a person" name="person" key={person} defaultValue={person || ''} placeholder="Your user ID, or a visitor ID" maxLength={200} required />
          <Submit variant="outline">Find</Submit>
        </ActionForm>
        <div className="flex flex-wrap gap-2">
          {person && <LinkButton variant="ghost" href="/dashboard/consent/log">Show everyone</LinkButton>}
          {check.entries > 0 && <LinkButton external href={`/dashboard/consent/export${person ? `?entry=${entry}` : ''}`} download><DownloadIcon data-icon="inline-start" />Download {person ? 'this person’s evidence' : 'the full log'}</LinkButton>}
        </div>
      </div>
      {rows.length ? (
        <Grid head={[['No.', 'right'], 'When', 'Person', 'Choices', 'How', 'Notice']}>
          <TableBody>
            {rows.map((e) => {
              if (e.purged_at) return <TableRow key={e.seq} className="text-muted-foreground"><TableCell className="text-right tabular-nums">{e.seq}</TableCell><TableCell>{dayTime(e.at)}</TableCell><TableCell colSpan={4}>Details cleared after the retention period</TableCell></TableRow>;
              const p = JSON.parse(e.payload);
              return (
                <TableRow key={e.seq}>
                  <TableCell className="text-right tabular-nums">{e.seq}</TableCell>
                  <TableCell>{dayTime(e.at)}</TableCell>
                  <TableCell><Link className="link" href={`/dashboard/consent/log?entry=${e.seq}`}><code>{e.person.length > 18 ? `${e.person.slice(0, 16)}…` : e.person}</code></Link></TableCell>
                  <TableCell>
                    {Object.entries(p.decisions).map(([k, v]) => {
                      const Icon = v ? CircleCheckIcon : MinusIcon;
                      return <div key={k} className={`flex items-center gap-1.5 ${v ? '' : 'text-muted-foreground'}`}><Icon aria-hidden="true" className={`size-3.5 ${v ? 'text-success' : ''}`} />{v ? 'Yes' : 'No'}: {titles.get(k) || k}</div>;
                    })}
                  </TableCell>
                  <TableCell>{HOW[p.method] || p.method.replace('server:', 'Your server: ')}</TableCell>
                  <TableCell>v{p.notice.version}, {p.language}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Grid>
      ) : <Empty icon={ScrollTextIcon}>No choices yet. They appear here as soon as the notice is on your site.</Empty>}
      {!person && rows.length === 100 && <p className="text-muted-foreground">Showing the latest 100. The download has everything.</p>}
    </div>
  );
}
