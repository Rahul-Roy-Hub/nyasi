import { DatabaseIcon } from 'lucide-react';
import { ActionForm, Code, Confirm, Lines, Reveal, Submit } from '@/components/client';
import { Area, Empty, Field, Head, Id, Pair, Panel, Row, Rows, Section, Tick } from '@/components/kit';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { FieldDescription, FieldLegend, FieldSet } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { BY_HAND, openFindings, stores } from '@/lib/map.js';
import { requireUser } from '@/lib/session.js';
import { dayTime, plural } from '@/lib/util.js';
import { CHECKS } from '@/scanner/checks.js';
import { categoryLabel } from '@/scanner/scan.js';
import { addStore, confirmAll, removeStore, saveStore, settleFinding, uploadScan } from './actions.js';

export const metadata = { title: 'Data map' };

const retention = (s) => (!s.retention_months ? 'No retention period yet' : `Kept for ${s.retention_months % 12 ? plural(s.retention_months, 'month') : plural(s.retention_months / 12, 'year')}`);

function storeLine(s) {
  const used = s.fields.filter((f) => f.status !== 'dismissed');
  const waiting = used.filter((f) => f.status === 'suggested').length;
  return {
    id: s.id,
    title: s.name,
    about: `${[...new Set(used.filter((f) => f.category !== 'link').map((f) => f.label))].join(', ') || 'Links to people only'}. ${retention(s)}.`,
    end: <>{used.some((f) => f.high) && <Badge variant="destructive">High risk</Badge>}{waiting > 0 && <Badge variant="outline">{waiting} to confirm</Badge>}</>,
    body: (
      <>
        <p className="text-muted-foreground">{s.format === BY_HAND ? BY_HAND : `${s.format}, ${s.project}/${s.source}`}</p>
        <ActionForm action={saveStore}>
          <Id value={s.id} />
          <FieldSet className="gap-2.5">
            <FieldLegend variant="label">Personal data in this store</FieldLegend>
            {s.fields.map((f) => <Tick key={f.id} name="field" value={f.id} defaultChecked={f.status !== 'dismissed'} label={<span className="flex flex-wrap items-center gap-x-2 gap-y-1">{f.name !== f.label && <code>{f.name}</code>}<span>{f.label}</span>{f.high ? <Badge variant="destructive">{categoryLabel(f.category)}</Badge> : null}</span>} />)}
            <FieldDescription>Untick anything that is not personal data.</FieldDescription>
          </FieldSet>
          <Field label="Anything the scan missed" name="more" hint="Separate with commas" />
          <Pair>
            <Field label="Keep for (months)" name="months" type="number" min={12} max={1200} defaultValue={s.retention_months ?? ''} />
            <Field label="Column that identifies a person" name="key" defaultValue={s.person_key ?? ''} />
          </Pair>
          <Field label="Why this long" name="reason" defaultValue={s.retention_reason ?? ''} hint="For example “Tax law asks for invoices”. People see this when data is kept after they ask you to delete it." />
          <Submit>Save</Submit>
        </ActionForm>
        {s.format === BY_HAND && <ActionForm action={removeStore}><Id value={s.id} /><Confirm ask={`Remove ${s.name} from the map?`} detail="Its retention period and notes are removed too." yes="Remove it" size="sm">Remove from the map</Confirm></ActionForm>}
      </>
    ),
  };
}

export default async function MapPage() {
  const { db, org } = await requireUser();
  const [list, problems, handled, last, firms] = await Promise.all([
    stores(db, org.id), openFindings(db, org.id),
    db.all("select * from nyasi.findings where org_id = ? and status = 'accepted' order by updated_at desc", org.id),
    db.get('select * from nyasi.scans where org_id = ? order by at desc limit 1', org.id),
    db.get("select count(*) as waiting from nyasi.vendors where org_id = ? and status = 'suggested'", org.id),
  ]);
  const waiting = list.flatMap((s) => s.fields).filter((f) => f.status === 'suggested').length + firms.waiting;
  const how = (
    <div className="grid gap-3.5">
      <p>Run this in the kit’s folder. It reads schema files and code on your own machine, and never opens your data.</p>
      <Code text="npm run scan -- C:\path\to\your\project" />
      <p>It saves <code>nyasi-scan.json</code>. Add that file here. Scan each repository separately if you have more than one.</p>
      <ActionForm action={uploadScan} className="sm:grid-cols-[minmax(0,20rem)_max-content] sm:gap-3">
        <Input type="file" name="file" accept=".json,application/json" aria-label="Scan file" className="h-9 bg-background dark:bg-background py-1.5" required />
        <Submit>Add scan</Submit>
      </ActionForm>
    </div>
  );

  return (
    <>
      <Head title="Data map" lead={last ? `Last scan: ${last.project}, ${dayTime(last.at)}` : 'Where personal data lives in your product.'} />
      {last ? <Reveal label="Scan again" className="-mt-4 mb-4"><Panel>{how}</Panel></Reveal> : <Panel title="Scan your code">{how}</Panel>}

      {waiting > 0 && (
        <Alert variant="info" role="note" className="mt-4 px-4 py-3">
          <AlertDescription>
            <ActionForm action={confirmAll} className="items-center gap-3 sm:grid-cols-[minmax(0,1fr)_max-content] sm:gap-6">
              <p className="mb-0!">{plural(waiting, 'suggestion')} from the scan. Check the stores below and the Vendors page, then confirm the rest together.</p>
              <Submit variant="outline">Confirm all</Submit>
            </ActionForm>
          </AlertDescription>
        </Alert>
      )}

      {problems.length > 0 && (
        <Section title="Problems in your code">
          <Rows>
            {problems.map((f) => (
              <Row key={f.id} cite={CHECKS[f.check_id].cite} title={CHECKS[f.check_id].title} end={<Badge variant={f.severity === 'high' ? 'destructive' : 'outline'}>{f.severity === 'high' ? 'High' : 'Medium'}</Badge>}>
                <p><code>{f.project}/{f.file}:{f.line}</code>{f.evidence && <> {f.evidence}</>}</p>
                <p className="text-foreground">{CHECKS[f.check_id].fix}</p>
                <Reveal label="Already handled?">
                  <ActionForm action={settleFinding} className="max-w-md gap-3"><Id value={f.id} /><Id name="status" value="accepted" /><Field label="How is it handled?" name="note" required /><Submit variant="outline" size="sm">Mark as handled</Submit></ActionForm>
                </Reveal>
              </Row>
            ))}
          </Rows>
        </Section>
      )}

      <Section title="Stores" lead="Each table or place that holds personal data. Open one to confirm what it holds and how long you keep it.">
        {list.length ? <Lines items={list.map(storeLine)} /> : <Empty icon={DatabaseIcon}>No stores yet. Scan your code, or add one by hand.</Empty>}
      </Section>

      <Panel className="mt-10" title="Add a store by hand" lead="For places the scan cannot see, such as a spreadsheet, a shared drive or a WhatsApp Business account.">
        <ActionForm action={addStore} className="max-w-2xl" clear>
          <Field label="Name" name="name" placeholder="Support spreadsheet" maxLength={100} required />
          <Area label="Kinds of personal data" name="data" rows={3} placeholder="Name, Phone number, Delivery address" hint="Separate with commas or new lines" required />
          <Pair>
            <Field label="Keep for (months)" name="months" type="number" min={12} max={1200} />
            <Field label="How you find a person in it" name="key" placeholder="phone" />
          </Pair>
          <Submit>Add store</Submit>
        </ActionForm>
      </Panel>

      {handled.length > 0 && (
        <Section title="Handled problems">
          <Rows>
            {handled.map((f) => (
              <Row key={f.id} cite={CHECKS[f.check_id].cite} title={CHECKS[f.check_id].title} end={<ActionForm action={settleFinding}><Id value={f.id} /><Id name="status" value="open" /><Submit variant="ghost" size="sm">Reopen</Submit></ActionForm>}>
                <p><code>{f.file}:{f.line}</code></p><p>{f.note}</p>
              </Row>
            ))}
          </Rows>
        </Section>
      )}
    </>
  );
}
