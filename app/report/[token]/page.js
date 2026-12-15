import { notFound } from 'next/navigation';
import { Bare } from '@/components/bare';
import { Print } from '@/components/client';
import { Facts, Grid, Mark, Row, Rows, STATUS, STATUS_ICON, STATUS_TEXT } from '@/components/kit';
import { TableBody, TableCell, TableRow } from '@/components/ui/table';
import { getApp } from '@/lib/app.js';
import { openReport } from '@/lib/readiness.js';
import { day, dayTime } from '@/lib/util.js';

export const metadata = { title: 'DPDP readiness report' };
const SOURCE = { checked: 'Checked by Nyasi', declared: 'Stated by the company' };

export default async function SharedReportPage({ params }) {
  const report = await openReport(getApp().db, (await params).token);
  if (!report) notFound();
  const { snapshot: s } = report;
  const counts = [['met', s.totals.met], ['partial', s.totals.partial], ['gap', s.totals.gaps]];
  return (
    <Bare wide title={`${s.company}: DPDP readiness report`} lead={`As it stood on ${dayTime(s.at)}`} action={<Print />}>
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <div className="grid gap-1"><p className="figure font-heading text-5xl leading-none font-semibold tracking-tight">{s.totals.met} of {s.totals.total}</p><p className="text-muted-foreground">requirements in place</p></div>
        <ul className="flex flex-wrap gap-x-5 gap-y-1">{counts.map(([status, n]) => { const Icon = STATUS_ICON[status]; return <li key={status} className="flex items-center gap-1.5"><Icon className={`size-4 ${STATUS_TEXT[status]}`} aria-hidden="true" /><span className="text-muted-foreground">{STATUS[status]}</span> <b className="font-medium tabular-nums">{n}</b></li>; })}</ul>
      </div>
      <div className="grid gap-2 rounded-lg bg-muted px-4 py-3.5">
        <p>This is the company’s own assessment against the Digital Personal Data Protection Act, 2023 and Rules, 2025. It is not a certificate, an audit or legal advice.</p>
        <p><b className="font-semibold">{SOURCE.checked}</b> means the software worked out the result from the company’s data map, consent log, requests, settings and website. <b className="font-semibold">{SOURCE.declared}</b> means someone at the company gave the answer, and nobody else has verified it.</p>
      </div>
      <Facts items={[['Website', s.site], ['Privacy contact', s.contact.email && [s.contact.name, s.contact.email].filter(Boolean).join(', ')], ['Link works until', day(report.expires_at)]]} />
      {s.groups.map((g) => (
        <section key={g.title} className="grid gap-3"><h2 className="text-lg font-semibold">{g.title}</h2>
          <Rows className="shadow-none print:overflow-visible">
            {g.results.map((r) => <Row key={r.title} cite={r.cite} title={r.title} end={<Mark status={r.status} />}><p>{r.note}</p>{r.source && r.status !== 'na' && <p className="text-xs">{SOURCE[r.source]}{r.at ? `, ${day(r.at)}` : ''}</p>}</Row>)}
          </Rows>
        </section>
      ))}
      {s.data.length > 0 && <section className="grid gap-2"><h2 className="text-lg font-semibold">Personal data held</h2><p>{s.data.join(', ')}</p></section>}
      {s.vendors.length > 0 && <section className="grid gap-3"><h2 className="text-lg font-semibold">Vendors that handle personal data</h2><Grid head={['Vendor', 'What for', 'Stored in']}><TableBody>{s.vendors.map((v) => <TableRow key={v.name}><TableCell className="font-medium">{v.name}</TableCell><TableCell className="whitespace-normal">{v.purpose}</TableCell><TableCell>{v.country || 'Not confirmed'}</TableCell></TableRow>)}</TableBody></Grid></section>}
    </Bare>
  );
}
